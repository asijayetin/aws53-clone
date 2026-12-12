import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  infoAction,
  actions,
}: {
  title: string;
  description?: string;
  infoAction?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div className="page-header-row">
        <h1>
          <span>{title}</span>
          {infoAction}
        </h1>
        {actions ? <div className="zone-page-actions">{actions}</div> : null}
      </div>
      {description ? <p>{description}</p> : null}
    </header>
  );
}
