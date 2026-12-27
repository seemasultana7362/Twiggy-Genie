export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export type SpiceLevel = "mild" | "medium" | "spicy" | "extra_spicy";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export const ORDER_LIFECYCLE: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export const SUPPORTED_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export type SupportedCity = (typeof SUPPORTED_CITIES)[number];

export interface Profile {
  user_id: string;
  full_name: string;
  city: string;
  address: string;
  lat: number | null;
  lng: number | null;
  diet_type: DietType;
  allergens: string[];
  default_budget: number | null;
  spice_preference: SpiceLevel;
  learned_preferences: Record<string, unknown>;
  is_eval_user: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisines: string[];
  description: string;
  rating: number;
  price_band: number;
  lat: number;
  lng: number;
  open_hours: string;
  open_time: string;
  close_time: string;
  is_open: boolean;
  avg_prep_mins: number;
  delivery_fee: number;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  diet_type: DietType;
  jain_friendly: boolean;
  allergens: string[];
  spice_level: SpiceLevel;
  spice_level_num: number;
  prep_minutes: number;
  rating: number;
  is_available: boolean;
}

export interface CartItemView {
  id: string;
  menu_item_id: string;
  name: string;
  price: number;
  quantity: number;
  line_total: number;
  notes: string;
  diet_type: DietType;
  jain_friendly: boolean;
  allergens: string[];
  spice_level: SpiceLevel;
}

export interface CartView {
  cart_id: string | null;
  restaurant: Pick<
    Restaurant,
    "id" | "name" | "city" | "delivery_fee" | "avg_prep_mins" | "is_open" | "open_hours"
  > | null;
  items: CartItemView[];
  subtotal: number;
  tax: number;
  delivery_fee: number;
  total: number;
  eta_mins: number;
  budget: number | null;
  within_budget: boolean;
  high_value_requires_reconfirm: boolean;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItemView[];
  subtotal: number;
  tax: number;
  delivery_fee: number;
  total: number;
  eta_mins: number;
  delivery_address: string;
  high_value_requires_reconfirm: boolean;
  warnings: string[];
}

export interface OrderEvent {
  id: string;
  order_id: string;
  status: OrderStatus;
  message: string;
  created_at: string;
}

export interface OrderRecord {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  confirmation_id: string | null;
  status: OrderStatus;
  items_snapshot: CartItemView[];
  subtotal: number;
  tax: number;
  delivery_fee: number;
  total: number;
  eta_mins: number;
  delivery_address: string;
  placed_at: string;
  updated_at: string;
  events?: OrderEvent[];
}

export type GuardrailCode =
  | "ALLERGEN_CONFLICT"
  | "DIET_VIOLATION"
  | "RESTAURANT_CLOSED"
  | "BUDGET_EXCEEDED"
  | "HIGH_VALUE_CONFIRMATION_REQUIRED"
  | "DIFFERENT_RESTAURANT"
  | "INVALID_CONFIRMATION"
  | "CONFIRMATION_EXPIRED"
  | "CONFIRMATION_ALREADY_USED"
  | "CART_MODIFIED"
  | "EMPTY_CART"
  | "ITEM_NOT_FOUND"
  | "RESTAURANT_NOT_FOUND"
  | "ORDER_NOT_FOUND"
  | "CANNOT_CANCEL_ORDER";
