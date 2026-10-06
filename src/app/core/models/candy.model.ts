export type CandyCategory = 'pochoclos' | 'bebidas' | 'golosinas' | 'combos';

export interface CandyProduct {
  id: string;
  name: string;
  description: string;
  category: CandyCategory;
  price: number;
  imageUrl: string;
  isCombo: boolean;
  pointsCost?: number;
  isAvailable: boolean;
}

export interface SelectedCandyItem {
  product: CandyProduct;
  quantity: number;
}
