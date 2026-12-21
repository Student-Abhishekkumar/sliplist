import type { NavigatorScreenParams } from '@react-navigation/native';

/**
 * Navigation map for Phase 1. Later phases add their own stack screens to
 * TripsStack and new tabs (Khata, Reports) to MainTabParamList.
 */
export type TripsStackParamList = {
  TripList: undefined;
  History: undefined;
  TripForm: { tripId?: string; draftId?: string } | undefined;
  TripDetail:
    | { tripId: string; draftId?: undefined }
    | { draftId: string; tripId?: undefined };
  PersonForm:
    | { tripId: string; personId?: string; draftId?: undefined }
    | { draftId: string; personId?: string; tripId?: undefined };
  ItemForm:
    | { tripId: string; personId: string; itemId?: string; draftId?: undefined }
    | { draftId: string; personId: string; itemId?: string; tripId?: undefined };
  PasteList:
    | { tripId?: string; initialTitle?: string; initialDate?: string; initialText?: string }
    | undefined;
  ScanList: { tripId?: string; initialTitle?: string; initialDate?: string } | undefined;
  ScanReview: { scanId: string };
  ShoppingList: { tripId: string };
  ExtraCharges: { tripId: string };
  ExtraForm: { tripId: string; extraId?: string };
  SplitPreview: { tripId: string };
  SlipPreview: { tripId: string; personId?: string };
};

export type SettingsStackParamList = {
  SettingsHome: undefined;
};

export type MainTabParamList = {
  TripsTab: NavigatorScreenParams<TripsStackParamList>;
  SettingsTab: NavigatorScreenParams<SettingsStackParamList>;
};
