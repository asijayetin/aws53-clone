from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.security import require_authenticated_session
from app.db.dependencies import get_db
from app.schemas.common import BulkDeleteRequest, BulkDeleteResponse, PageResponse
from app.schemas.dns_record import BindImportRequest, BulkDnsRecordCreate, DnsRecordCreate, DnsRecordRead, DnsRecordUpdate
from app.services.bind_zone import parse_bind_zone
from app.services.dns_record_service import DnsRecordService

router = APIRouter(
    prefix="/hosted-zones/{zone_id}/records",
    tags=["DNS records"],
    dependencies=[Depends(require_authenticated_session)],
)


@router.post("/bulk-delete", response_model=BulkDeleteResponse)
def delete_dns_records(zone_id: str, payload: BulkDeleteRequest, db: Session = Depends(get_db)):
    count = DnsRecordService(db).delete_many(zone_id, payload.ids)
    return BulkDeleteResponse(deleted_count=count)


@router.post("/import-bind", response_model=list[DnsRecordRead], status_code=status.HTTP_201_CREATED)
def import_bind_records(zone_id: str, payload: BindImportRequest, db: Session = Depends(get_db)):
    service = DnsRecordService(db)
    zone = service._get_zone(zone_id)
    parsed = parse_bind_zone(payload.contents, zone.name)
    return service.import_records(zone_id, parsed)


@router.post("/bulk", response_model=list[DnsRecordRead], status_code=status.HTTP_201_CREATED)
def create_dns_records(zone_id: str, payload: BulkDnsRecordCreate, db: Session = Depends(get_db)):
    return DnsRecordService(db).create_many(zone_id, payload.records)


@router.get("", response_model=PageResponse[DnsRecordRead])
def list_dns_records(
    zone_id: str,
    q: str | None = Query(default=None, max_length=254),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return DnsRecordService(db).list(zone_id, q.strip() if q else None, offset, limit)


@router.post("", response_model=DnsRecordRead, status_code=status.HTTP_201_CREATED)
def create_dns_record(zone_id: str, payload: DnsRecordCreate, db: Session = Depends(get_db)):
    return DnsRecordService(db).create(zone_id, payload)


@router.get("/{record_id}", response_model=DnsRecordRead)
def get_dns_record(zone_id: str, record_id: str, db: Session = Depends(get_db)):
    return DnsRecordService(db).get(zone_id, record_id)


@router.patch("/{record_id}", response_model=DnsRecordRead)
def update_dns_record(zone_id: str, record_id: str, payload: DnsRecordUpdate, db: Session = Depends(get_db)):
    return DnsRecordService(db).update(zone_id, record_id, payload)


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
def delete_dns_record(zone_id: str, record_id: str, db: Session = Depends(get_db)) -> Response:
    DnsRecordService(db).delete(zone_id, record_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

