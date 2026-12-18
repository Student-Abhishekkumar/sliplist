import { SqliteTripRepository } from './SqliteTripRepository';
import type { TripRepository } from './types';

export type {
  CreateExtraInput,
  CreateItemInput,
  CreatePersonInput,
  CreateTripInput,
  CreateTripWithPeopleInput,
  DraftPersonInput,
  EnsureSlipInput,
  PersonWithItems,
  ShoppingData,
  ShoppingItem,
  ShoppingParticipant,
  SlipDefaultsInput,
  TripDetail,
  TripRepository,
  TripSummary,
  UpdateExtraInput,
  UpdateItemInput,
  UpdatePersonInput,
  UpdateSlipInput,
  UpdateTripInput,
} from './types';

/**
 * Single repository instance used by the Zustand stores. Swap this line for a
 * cloud-backed implementation later if needed.
 */
export const tripRepository: TripRepository = new SqliteTripRepository();
