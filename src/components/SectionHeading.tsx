import type { ReactNode } from 'react';

interface SectionHeadingProps {
  index: string;
  id: string;
  title: string;
  description: string;
  action?: ReactNode;
}

export function SectionHeading({ index, id, title, description, action }: SectionHeadingProps) {
  return (
    <div className="section-heading">
      <div className="section-heading__text">
        <h2 id={id} className="section-heading__title">
          <span className="section-heading__index">{index}</span>
          {title}
        </h2>
        <p className="section-heading__description">{description}</p>
      </div>
      {action && <div className="section-heading__action">{action}</div>}
    </div>
  );
}
