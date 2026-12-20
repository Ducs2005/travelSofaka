import type { TripPlan } from '@/domain/entities/trip';
import { resolvePlace } from '../explore/destinations';

export function plannerDraft(
  params: { newTrip?: boolean; destinationTitle?: string },
  current: TripPlan | null,
) {
  const place = params.destinationTitle?.trim();
  const editing = params.newTrip || place ? null : current;
  return {
    editId: editing?.id,
    title: place || editing?.title || '',
    destination: place || editing?.destinations.join(', ') || '',
  };
}

export function appendDestination(trip: TripPlan, title: string) {
  const name = title.trim();
  const place = resolvePlace({ title: name });
  if (!place || trip.destinations.some(item => resolvePlace({ title: item })?.id === place.id)) {
    return null;
  }
  const { budgetTotal, startDate, endDate } = trip;
  return { title: trip.title, budgetTotal, startDate, endDate, destinations: [...trip.destinations, name] };
}
