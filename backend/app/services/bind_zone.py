import re
from collections import OrderedDict

from app.core.errors import DomainValidationError
from app.models.dns_record import DnsRecordType
from app.schemas.dns_record import DnsRecordCreate
from app.services.dns_validation import normalize_record_name, normalize_zone_name

_SUPPORTED = {record_type.value for record_type in DnsRecordType}
_RR_TTL = re.compile(r"^\d+(?:[wdhms]\d*[wdhms]*)?$", re.IGNORECASE)


def _logical_records(contents: str) -> list[tuple[str, bool]]:
    records: list[tuple[str, bool]] = []
    buffer: list[str] = []
    depth = 0
    quoted = False
    escaped = False
    starts_indented = False

    for line in contents.splitlines():
        if not buffer:
            starts_indented = bool(line[:1].isspace())
        for character in line:
            if escaped:
                buffer.append(character)
                escaped = False
                continue
            if character == "\\":
                buffer.append(character)
                escaped = True
                continue
            if character == '"':
                quoted = not quoted
                buffer.append(character)
                continue
            if not quoted and character == ";":
                break
            if not quoted and character == "(":
                depth += 1
                buffer.append(" ")
                continue
            if not quoted and character == ")":
                depth -= 1
                if depth < 0:
                    raise DomainValidationError("BIND zone file has an unmatched closing parenthesis")
                buffer.append(" ")
                continue
            buffer.append(character)
        if depth == 0 and buffer:
            logical = "".join(buffer).strip()
            if logical:
                records.append((logical, starts_indented))
            buffer.clear()
        elif depth > 0:
            buffer.append(" ")

    if quoted or depth != 0 or escaped:
        raise DomainValidationError("BIND zone file has an unterminated quote or parenthesized record")
    if buffer:
        logical = "".join(buffer).strip()
        if logical:
            records.append((logical, starts_indented))
    return records


def _tokens(record: str) -> list[str]:
    tokens: list[str] = []
    current: list[str] = []
    quoted = False
    escaped = False
    for character in record:
        if escaped:
            current.append(character)
            escaped = False
        elif character == "\\":
            escaped = True
        elif character == '"':
            quoted = not quoted
        elif character.isspace() and not quoted:
            if current:
                tokens.append("".join(current))
                current.clear()
        else:
            current.append(character)
    if escaped:
        current.append("\\")
    if current:
        tokens.append("".join(current))
    return tokens


def _ttl_seconds(value: str) -> int:
    parts = re.findall(r"(\d+)([wdhms]?)", value.lower())
    if not parts or "".join(number + unit for number, unit in parts) != value.lower():
        raise DomainValidationError(f"Invalid BIND TTL: {value}")
    multipliers = {"w": 604800, "d": 86400, "h": 3600, "m": 60, "s": 1, "": 1}
    ttl = sum(int(number) * multipliers[unit] for number, unit in parts)
    if not 1 <= ttl <= 2_147_483_647:
        raise DomainValidationError("BIND TTL must be between 1 and 2147483647 seconds")
    return ttl


def _absolute_name(value: str, origin: str, zone: str) -> str:
    if value == ".":
        return "."
    expanded = origin if value == "@" else value if value.endswith(".") else f"{value}.{origin}"
    return normalize_record_name(expanded, zone)


def _absolute_target(value: str, origin: str) -> str:
    if value == ".":
        return "."
    expanded = origin if value == "@" else value if value.endswith(".") else f"{value}.{origin}"
    return normalize_zone_name(expanded)


def parse_bind_zone(contents: str, zone_name: str) -> list[DnsRecordCreate]:
    """Parse supported Route 53 record types from a basic BIND zone file."""
    zone = normalize_zone_name(zone_name)
    origin = zone
    default_ttl = 300
    last_owner: str | None = None
    grouped: OrderedDict[tuple[str, str], dict] = OrderedDict()

    for line_number, (line, starts_indented) in enumerate(_logical_records(contents), start=1):
        tokens = _tokens(line)
        if not tokens:
            continue
        directive = tokens[0].upper()
        if directive == "$ORIGIN":
            if len(tokens) != 2:
                raise DomainValidationError(f"BIND line {line_number}: $ORIGIN needs one domain")
            origin = _absolute_name(tokens[1], zone, zone)
            if origin != zone and not origin.endswith(f".{zone}"):
                raise DomainValidationError("BIND $ORIGIN must stay inside the hosted zone")
            continue
        if directive == "$TTL":
            if len(tokens) != 2:
                raise DomainValidationError(f"BIND line {line_number}: $TTL needs one value")
            default_ttl = _ttl_seconds(tokens[1])
            continue
        if directive.startswith("$"):
            raise DomainValidationError(f"BIND directive {tokens[0]} is not supported")

        owner_omitted = starts_indented and last_owner is not None
        type_start = 0 if owner_omitted else 1
        type_index = next((
            index for index in range(type_start, len(tokens))
            if tokens[index].upper() not in {"IN", "CH", "HS", "CS"}
            and not _RR_TTL.fullmatch(tokens[index])
        ), None)
        if type_index is None:
            raise DomainValidationError(f"BIND line {line_number}: record type is missing")
        record_type = tokens[type_index].upper()
        if not owner_omitted:
            owner_token_index = 0
            owner_token = tokens[0]
            last_owner = owner_token
        else:
            owner_token_index = -1
            owner_token = last_owner or "@"

        owner = _absolute_name(owner_token, origin, zone)
        if owner != zone and not owner.endswith(f".{zone}"):
            raise DomainValidationError(f"BIND line {line_number}: record owner is outside the hosted zone")

        ttl = default_ttl
        attribute_start = 0 if owner_omitted else owner_token_index + 1
        for token in tokens[attribute_start:type_index]:
            if token.upper() == "IN":
                continue
            if _RR_TTL.fullmatch(token):
                ttl = _ttl_seconds(token)
            elif token.upper() in {"CH", "HS", "CS"}:
                raise DomainValidationError(f"BIND line {line_number}: only the IN class is supported")

        data = tokens[type_index + 1 :]
        if record_type not in _SUPPORTED:
            continue
        try:
            if record_type in {"A", "AAAA", "CNAME", "NS", "PTR"}:
                if len(data) != 1:
                    raise ValueError
                value = _absolute_target(data[0], origin) if record_type in {"CNAME", "NS", "PTR"} else data[0]
                values = [{"value": value}]
            elif record_type == "TXT":
                if not data:
                    raise ValueError
                values = [{"value": "".join(data)}]
            elif record_type == "MX":
                if len(data) != 2:
                    raise ValueError
                values = [{"priority": int(data[0]), "exchange": _absolute_target(data[1], origin)}]
            elif record_type == "SRV":
                if len(data) != 4:
                    raise ValueError
                values = [{"priority": int(data[0]), "weight": int(data[1]), "port": int(data[2]), "target": _absolute_target(data[3], origin)}]
            elif record_type == "SOA":
                if len(data) != 7:
                    raise ValueError
                values = [{
                    "mname": _absolute_target(data[0], origin),
                    "rname": _absolute_target(data[1], origin),
                    "serial": int(data[2]),
                    "refresh": int(data[3]),
                    "retry": int(data[4]),
                    "expire": int(data[5]),
                    "minimum": int(data[6]),
                }]
            else:  # CAA
                if len(data) != 3:
                    raise ValueError
                values = [{"flags": int(data[0]), "tag": data[1], "value": data[2]}]
        except (ValueError, IndexError) as exc:
            raise DomainValidationError(f"BIND line {line_number}: invalid {record_type} record data") from exc

        key = (owner, record_type)
        entry = grouped.setdefault(key, {"name": owner, "type": record_type, "ttl": ttl, "values": []})
        if entry["ttl"] != ttl:
            raise DomainValidationError(f"BIND line {line_number}: one record set cannot have multiple TTL values")
        entry["values"].extend(values)

    if not grouped:
        raise DomainValidationError("BIND zone file did not contain any supported DNS records")
    if len(grouped) > 1000 or any(len(entry["values"]) > 100 for entry in grouped.values()):
        raise DomainValidationError("BIND import is limited to 1000 record sets and 100 values per set")
    try:
        return [DnsRecordCreate.model_validate(entry) for entry in grouped.values()]
    except Exception as exc:
        raise DomainValidationError(f"BIND zone file contains an invalid DNS record: {exc}") from exc
