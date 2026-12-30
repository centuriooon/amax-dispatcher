import { CategoryLabels, ServiceDto } from "@/lib/client-types";
import { CATEGORIES } from "@/lib/constants";

export function ServiceOptions({ services, labels }: { services: ServiceDto[]; labels: CategoryLabels }) {
  return <>
    <option value="">Select a service alias</option>
    {CATEGORIES.map((category) => {
      const items = services.filter((service) => service.category === category);
      if (!items.length) return null;
      return <optgroup key={category} label={labels[category] ?? category}>
        {items.map((service) => <option key={service.id} value={service.id}>
          {service.friendlyName} · {service.providerName} · #{service.externalServiceId}
        </option>)}
      </optgroup>;
    })}
  </>;
}
