import type { ShoppingData } from '../repositories';
import type { ComputeTripSplitInput } from './split';

/** Build the split calculator input from a loaded shopping snapshot. */
export function toTripSplitInput(shopping: ShoppingData): ComputeTripSplitInput {
  return {
    people: shopping.people.map((person) => ({ id: person.id, name: person.name })),
    purchases: shopping.items.map((item) => ({
      id: item.id,
      name: item.name,
      unit: item.unit,
      pricePaise: item.pricePaise,
      participants: item.participants.map((participant) => ({
        personId: participant.personId,
        qtyMilli: participant.qtyMilli,
      })),
    })),
    extraChargesPaise: shopping.trip.extraChargesPaise,
    roundOffMode: shopping.trip.roundOffMode,
  };
}
