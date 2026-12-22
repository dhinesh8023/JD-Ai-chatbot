import { Layers } from 'lucide-react';
import { Badge, Card, EmptyState } from '@jd-ai/ui';

export interface ModuleFoundationPageProps {
  title: string;
  phase: string;
  description: string;
  plannedCapabilities: string[];
}

export function ModuleFoundationPage({
  title,
  phase,
  description,
  plannedCapabilities,
}: ModuleFoundationPageProps) {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
        <Badge tone="purple">{phase}</Badge>
      </div>

      <Card className="p-6 space-y-5">
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title={`${title} Foundation Prepared`}
          description={description}
        />

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
            Planned Deliverables
          </h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {plannedCapabilities.map((item) => (
              <li
                key={item}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}
