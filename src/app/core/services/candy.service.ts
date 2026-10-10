import { Injectable, signal, computed, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { CandyProduct, SelectedCandyItem, CandyCategory } from '../models/candy.model';

const SEED_CANDY_PRODUCTS: CandyProduct[] = [
  {
    id: 'combo-vip-1',
    name: 'Combo VIP Pochoclos + Gaseosa 1L',
    description: 'Balde gigante de pochoclos salados o dulces recién hechos + 2 vasos de 1L a elección.',
    category: 'combos',
    price: 4500,
    imageUrl: 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=600&auto=format&fit=crop',
    isCombo: true,
    pointsCost: 500,
    isAvailable: true
  },
  {
    id: 'nacho-supreme',
    name: 'Nacho Dip Supreme Combo',
    description: 'Nachos crocantes con dip de queso cheddar caliente, salsa picante y jalapeños.',
    category: 'combos',
    price: 3800,
    imageUrl: 'https://images.unsplash.com/photo-1513456852971-30c0b8199d4d?w=600&auto=format&fit=crop',
    isCombo: true,
    pointsCost: 450,
    isAvailable: true
  },
  {
    id: 'combo-duo-2',
    name: 'Combo Dúo Pochoclos + 2 Cervezas',
    description: 'Balde mediano de pochoclos + 2 latas heladas de cerveza premium.',
    category: 'combos',
    price: 5800,
    imageUrl: 'https://images.unsplash.com/photo-1578849278619-e73505e9610f?w=600&auto=format&fit=crop',
    isCombo: true,
    pointsCost: 650,
    isAvailable: true
  },
  {
    id: 'pochoclo-gigante',
    name: 'Pochoclos Gigantes (Salados/Dulces)',
    description: 'Balde individual gigante de pochoclos crocantes recargable.',
    category: 'pochoclos',
    price: 2500,
    imageUrl: 'https://images.unsplash.com/photo-1512149177596-f817c7ef5d4c?w=600&auto=format&fit=crop',
    isCombo: false,
    pointsCost: 300,
    isAvailable: true
  },
  {
    id: 'bebida-1l',
    name: 'Gaseosa Vaso 1 Litro',
    description: 'Coca-Cola, Sprite, Fanta o Coca Zero helada en vaso de colección.',
    category: 'bebidas',
    price: 1500,
    imageUrl: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop',
    isCombo: false,
    pointsCost: 180,
    isAvailable: true
  },
  {
    id: 'cerveza-lata',
    name: 'Cerveza Premium 473ml',
    description: 'Lata de cerveza tirada helada Stella Artois o Heineken.',
    category: 'bebidas',
    price: 2200,
    imageUrl: 'https://images.unsplash.com/photo-1608270586620-248524c67de9?w=600&auto=format&fit=crop',
    isCombo: false,
    pointsCost: 250,
    isAvailable: true
  },
  {
    id: 'chocolate-bar',
    name: 'Chocolate Block 170g',
    description: 'Tableta de chocolate con leche y maní tostado.',
    category: 'golosinas',
    price: 1800,
    imageUrl: 'https://images.unsplash.com/photo-1511381939415-e44015466834?w=600&auto=format&fit=crop',
    isCombo: false,
    pointsCost: 200,
    isAvailable: true
  },
  {
    id: 'gomitas-pack',
    name: 'Gomitas Mogul Ácidas 200g',
    description: 'Paquete de gomitas frutales ácidas de colores.',
    category: 'golosinas',
    price: 1200,
    imageUrl: 'https://images.unsplash.com/photo-1582058091505-f87a2e55a40f?w=600&auto=format&fit=crop',
    isCombo: false,
    pointsCost: 150,
    isAvailable: true
  }
];

@Injectable({
  providedIn: 'root'
})
export class CandyService {
  private supabase = inject(SupabaseService);

  readonly products = signal<CandyProduct[]>([]);
  readonly selectedItems = signal<SelectedCandyItem[]>([]);
  readonly selectedCategory = signal<string>('todos');
  readonly isLoading = signal<boolean>(false);

  // filtro los productos segun la categoria
  readonly filteredProducts = computed(() => {
    const cat = this.selectedCategory();
    if (cat === 'todos') return this.products();
    return this.products().filter(p => p.category === cat);
  });

  // total en pesos de lo seleccionado
  readonly candyTotal = computed(() => {
    return this.selectedItems().reduce((sum, item) => {
      return sum + (item.product.price * item.quantity);
    }, 0);
  });

  // cantidad total de productos
  readonly totalItemsCount = computed(() => {
    return this.selectedItems().reduce((sum, item) => sum + item.quantity, 0);
  });

  constructor() {
    this.fetchProducts();
  }

  async fetchProducts(): Promise<void> {
    try {
      this.isLoading.set(true);
      const { data, error } = await this.supabase.api
        .from('candy_products')
        .select('*')
        .order('price', { ascending: true });

      if (!error && data && data.length > 0) {
        const mapped: CandyProduct[] = data.map(item => ({
          id: item.id,
          name: item.name,
          description: item.description,
          category: item.category as CandyCategory,
          price: parseFloat(item.price),
          imageUrl: item.image_url || 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=600&auto=format&fit=crop',
          isCombo: item.is_combo,
          pointsCost: item.points_cost || 300,
          isAvailable: true
        }));
        this.products.set(mapped);
      } else {
        // si la tabla de Supabase está vacía la sembramos y leemos de Supabase
        await this.seedSupabaseCandy();
      }
    } catch (err) {
      console.error('Error al consultar candy_products en Supabase DB:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  async seedSupabaseCandy(): Promise<void> {
    const payload = SEED_CANDY_PRODUCTS.map(p => ({
      id: p.id,
      name: p.name,
      description: p.description,
      category: p.category,
      price: p.price,
      image_url: p.imageUrl,
      is_combo: p.isCombo,
      points_cost: p.pointsCost,
      is_available: true
    }));

    try {
      await this.supabase.api.from('candy_products').upsert(payload);
      const { data } = await this.supabase.api.from('candy_products').select('*').order('price', { ascending: true });
      if (data && data.length > 0) {
        const mapped: CandyProduct[] = data.map(item => ({
          id: item.id,
          name: item.name,
          description: item.description,
          category: item.category as CandyCategory,
          price: parseFloat(item.price),
          imageUrl: item.image_url || 'https://images.unsplash.com/photo-1585647347384-2593bc35786b?w=600&auto=format&fit=crop',
          isCombo: item.is_combo,
          pointsCost: item.points_cost || 300,
          isAvailable: true
        }));
        this.products.set(mapped);
      }
    } catch (e) {
      console.warn('Advertencia al sembrar tabla candy_products en Supabase DB:', e);
    }
  }

  getItemQuantity(productId: string): number {
    const found = this.selectedItems().find(i => i.product.id === productId);
    return found ? found.quantity : 0;
  }

  setItemQuantity(product: CandyProduct, quantity: number): void {
    const current = this.selectedItems();
    if (quantity <= 0) {
      this.selectedItems.set(current.filter(i => i.product.id !== product.id));
    } else {
      const existing = current.find(i => i.product.id === product.id);
      if (existing) {
        this.selectedItems.set(current.map(i => 
          i.product.id === product.id ? { ...i, quantity } : i
        ));
      } else {
        this.selectedItems.set([...current, { product, quantity }]);
      }
    }
  }

  increase(product: CandyProduct): void {
    const qty = this.getItemQuantity(product.id);
    this.setItemQuantity(product, qty + 1);
  }

  decrease(product: CandyProduct): void {
    const qty = this.getItemQuantity(product.id);
    if (qty > 0) {
      this.setItemQuantity(product, qty - 1);
    }
  }

  clearCart(): void {
    this.selectedItems.set([]);
  }
}
