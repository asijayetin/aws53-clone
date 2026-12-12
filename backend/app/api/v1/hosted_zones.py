from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.security import require_authenticated_session
from app.db.dependencies import get_db
from app.schemas.common import PageResponse
from app.schemas.hosted_zone import HostedZoneCreate, HostedZoneRead, HostedZoneUpdate
from app.services.hosted_zone_service import HostedZoneService

router = APIRouter(
    prefix="/hosted-zones",
    tags=["hosted zones"],
    dependencies=[Depends(require_authenticated_session)],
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

