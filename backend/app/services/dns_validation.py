import ipaddress
import re
from typing import Any

from app.core.errors import DomainValidationError
from app.models.dns_record import DnsRecordType

_LABEL = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_UNDERSCORE_LABEL = re.compile(r"^_[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_RECORD_FIELDS = {
    DnsRecordType.A: {"value"},
    DnsRecordType.AAAA: {"value"},
    DnsRecordType.CNAME: {"value"},
    DnsRecordType.TXT: {"value"},
    DnsRecordType.NS: {"value"},
    DnsRecordType.PTR: {"value"},
    DnsRecordType.MX: {"priority", "exchange"},
    DnsRecordType.SRV: {"priority", "weight", "port", "target"},
    DnsRecordType.CAA: {"flags", "tag", "value"},
    DnsRecordType.SOA: {"mname", "rname", "serial", "refresh", "retry", "expire", "minimum"},
}


def _normalize_hostname(value: str, *, allow_service_labels: bool = False, allow_wildcard: bool = False) -> str:
    raw = value.strip().rstrip(".")
    if not raw:
        raise DomainValidationError("A DNS name is required")
    try:
        ascii_name = raw.encode("idna").decode("ascii").lower()
    except UnicodeError as exc:
        raise DomainValidationError("DNS name contains an invalid internationalized label") from exc
    labels = ascii_name.split(".")
    if len(ascii_name) > 253 or any(not label or len(label) > 63 for label in labels):
        raise DomainValidationError("DNS names must be at most 253 characters with labels no longer than 63")
    for index, label in enumerate(labels):
        valid = bool(_LABEL.fullmatch(label))
        if allow_service_labels and label.startswith("_"):
            valid = bool(_UNDERSCORE_LABEL.fullmatch(label))
        if allow_wildcard and index == 0 and label == "*":
            valid = True
        if not valid:
            raise DomainValidationError(f"Invalid DNS label: {label}")
    return f"{ascii_name}."


def normalize_zone_name(value: str) -> str:
    return _normalize_hostname(value)


def normalize_record_name(value: str, zone_name: str) -> str:
    zone = normalize_zone_name(zone_name)
    raw = value.strip()
    if raw == "@":
        return zone
    if raw.endswith("."):
        name = _normalize_hostname(raw, allow_service_labels=True, allow_wildcard=True)
    else:
        base = zone[:-1]
        if raw.lower() == base or raw.lower().endswith(f".{base}"):
            name = _normalize_hostname(raw, allow_service_labels=True, allow_wildcard=True)
        else:
            name = _normalize_hostname(f"{raw}.{zone}", allow_service_labels=True, allow_wildcard=True)
    if name != zone and not name.endswith(f".{zone}"):
        raise DomainValidationError("Record name must be within its hosted zone")
    return name


def _normalize_target(value: str, *, allow_root: bool = False) -> str:
    if not isinstance(value, str):
        raise DomainValidationError("DNS target values must be strings")
    if value.strip() == "." and allow_root:
        return "."
    return _normalize_hostname(value)


def validate_record_values(record_type: DnsRecordType, values: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not values:
        raise DomainValidationError("At least one resource value is required")

    normalized: list[dict[str, Any]] = []
    for item in values:
        try:
            if not isinstance(item, dict) or set(item) != _RECORD_FIELDS[record_type]:
                raise DomainValidationError(f"Invalid fields for {record_type.value} resource value")
            if record_type == DnsRecordType.A:
                if not isinstance(item["value"], str):
                    raise DomainValidationError("IPv4 values must be strings")
                value = str(ipaddress.IPv4Address(item["value"]))
                normalized.append({"value": value})
            elif record_type == DnsRecordType.AAAA:
                if not isinstance(item["value"], str):
                    raise DomainValidationError("IPv6 values must be strings")
                value = str(ipaddress.IPv6Address(item["value"]))
                normalized.append({"value": value})
            elif record_type in {DnsRecordType.CNAME, DnsRecordType.NS, DnsRecordType.PTR}:
                normalized.append({"value": _normalize_target(item["value"])})
            elif record_type == DnsRecordType.TXT:
                value = item["value"]
                if not isinstance(value, str) or not value or len(value) > 4096:
                    raise DomainValidationError("TXT values must contain 1 to 4096 characters")
                normalized.append({"value": value})
            elif record_type == DnsRecordType.MX:
                priority = item["priority"]
                if type(priority) is not int or not 0 <= priority <= 65535:
                    raise DomainValidationError("MX priority must be between 0 and 65535")
                normalized.append({"priority": priority, "exchange": _normalize_target(item["exchange"], allow_root=True)})
            elif record_type == DnsRecordType.SRV:
                for field in ("priority", "weight", "port"):
                    if type(item[field]) is not int or not 0 <= item[field] <= 65535:
                        raise DomainValidationError(f"SRV {field} must be between 0 and 65535")
                normalized.append({
                    "priority": item["priority"],
                    "weight": item["weight"],
                    "port": item["port"],
                    "target": _normalize_target(item["target"], allow_root=True),
                })
            elif record_type == DnsRecordType.CAA:
                flags, raw_tag, value = item["flags"], item["tag"], item["value"]
                if type(flags) is not int or not 0 <= flags <= 255:
                    raise DomainValidationError("CAA flags must be between 0 and 255")
                if not isinstance(raw_tag, str):
                    raise DomainValidationError("CAA tag must be a string")
                tag = raw_tag.strip().lower()
                if tag not in {"issue", "issuewild", "iodef"}:
                    raise DomainValidationError("CAA tag must be issue, issuewild, or iodef")
                if not isinstance(value, str) or not value:
                    raise DomainValidationError("CAA value is required")
                normalized.append({"flags": flags, "tag": tag, "value": value})
            elif record_type == DnsRecordType.SOA:
                if not isinstance(item["mname"], str) or not isinstance(item["rname"], str):
                    raise DomainValidationError("SOA primary and responsible names must be DNS names")
                numeric_fields = ("serial", "refresh", "retry", "expire", "minimum")
                limits = {"serial": 4_294_967_295, "refresh": 2_147_483_647, "retry": 2_147_483_647, "expire": 2_147_483_647, "minimum": 2_147_483_647}
                numbers: dict[str, int] = {}
                for field in numeric_fields:
                    number = item[field]
                    if type(number) is not int or not 0 <= number <= limits[field]:
                        raise DomainValidationError(f"SOA {field} must be between 0 and {limits[field]}")
                    numbers[field] = number
                normalized.append({
                    "mname": _normalize_target(item["mname"]),
                    "rname": _normalize_target(item["rname"]),
                    **numbers,
                })
        except (KeyError, TypeError, ValueError) as exc:
            if isinstance(exc, DomainValidationError):
                raise
            raise DomainValidationError(f"Invalid {record_type.value} resource value") from exc
    return normalized
