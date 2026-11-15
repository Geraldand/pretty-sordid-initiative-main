// src/components/InitiativeItem.ts

export interface TokenStatus {
  name: string;
  duration: number;
  iconUrl?: string;
  isConcentration?: boolean;
}

export interface InitiativeItem {
  id: string;
  name: string;
  url: string;
  visible: boolean;
  active: boolean;
  count: string;
  ready: boolean;
  group: number;
  groupIndex: number;
  statuses?: TokenStatus[];
}