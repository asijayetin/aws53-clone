from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ResourceNotFoundError
from app.core.security import require_authenticated_session
from app.db.dependencies import get_db
from app.schemas.common import BulkDeleteRequest, BulkDeleteResponse, PageResponse
from app.schemas.hosted_zone import HostedZoneCreate, HostedZoneRead, HostedZoneUpdate
from app.models.dns_record import DnsRecord
from app.models.hosted_zone import HostedZone
from app.services.hosted_zone_service import HostedZoneService
from app.services.zone_export import export_zone_as_bind, export_zone_as_json

router = APIRouter(
    prefix="/hosted-zones",
    tags=["hosted zones"],
    dependencies=[Depends(require_authenticated_session)],
)


@router.post("/bulk-delete", response_model=BulkDeleteResponse)
def delete_hosted_zones(payload: BulkDeleteRequest, db: Session = Depends(get_db)):
    count = HostedZoneService(db).delete_many(payload.ids)
    return BulkDeleteResponse(deleted_count=count)


@router.get("/{zone_id}/export")
def export_hosted_zone(
    zone_id: str,
    format: Literal["json", "bind"] = Query(default="json"),
    db: Session = Depends(get_db),
):
    zone = db.get(HostedZone, zone_id)
    if zone is None:
        raise ResourceNotFoundError("Hosted zone not found")
    records = list(db.scalars(
        select(DnsRecord)
        .where(DnsRecord.hosted_zone_id == zone_id)
        .order_by(DnsRecord.name, DnsRecord.record_type)
    ).all())
    extension = "json" if format == "json" else "zone"
    filename = f"{zone.name.rstrip('.')}.{extension}"
    if format == "json":
        return Response(
            content=export_zone_as_json(zone, records),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    return Response(
        content=export_zone_as_bind(zone, records),
        media_type="text/dns",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("", response_model=PageResponse[HostedZoneRead])
def list_hosted_zones(
    q: str | None = Query(default=None, max_length=254),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return HostedZoneService(db).list(q.strip() if q else None, offset, limit)


@router.post("", response_model=HostedZoneRead, status_code=status.HTTP_201_CREATED)
def create_hosted_zone(payload: HostedZoneCreate, db: Session = Depends(get_db)):
    return HostedZoneService(db).create(payload)


@router.get("/{zone_id}", response_model=HostedZoneRead)
def get_hosted_zone(zone_id: str, db: Session = Depends(get_db)):
    return HostedZoneService(db).get(zone_id)


@router.patch("/{zone_id}", response_model=HostedZoneRead)
def update_hosted_zone(zone_id: str, payload: HostedZoneUpdate, db: Session = Depends(get_db)):
    return HostedZoneService(db).update(zone_id, payload)


@router.delete("/{zone_id}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
def delete_hosted_zone(zone_id: str, db: Session = Depends(get_db)) -> Response:
    HostedZoneService(db).delete(zone_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

