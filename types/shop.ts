export interface Shop {
  id: string;
  name: string;
  createdAt: Date;
}

// Category key → shop id. A category missing from the map is bought at "Any shop".
export type ShopAssignments = Record<string, string>;

// How a person groups their list. Personal, stored on users/{uid}.listView.
export type ListView = 'category' | 'shop';
