import type { HouseholdBackend } from '../householdService';
import type { GroceryBackend } from '../groceryService';
import type { RecipeBackend } from '../recipeService';
import type { MenuBackend } from '../menuService';
import type { PreferenceBackend } from '../preferenceService';
import type { ShopBackend } from '../shopService';

export interface DataBackend {
  households: HouseholdBackend;
  groceries: GroceryBackend;
  recipes: RecipeBackend;
  menu: MenuBackend;
  preferences: PreferenceBackend;
  shops: ShopBackend;
}
