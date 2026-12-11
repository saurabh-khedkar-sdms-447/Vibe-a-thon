import type { MenuItem } from "./types";

/** Seed menu. Prices are integer paise. One dish is unavailable so the rule is visible. */
export const MENU_ITEMS: readonly MenuItem[] = [
  { id: "veg-tikka", name: "Paneer tikka", category: "Starters", description: "Charred cottage cheese, mint chutney", pricePaise: 42_000, diet: "veg", available: true },
  { id: "chicken-tikka", name: "Chicken tikka", category: "Starters", description: "Yogurt-marinated chicken, tandoor", pricePaise: 45_000, diet: "non_veg", available: true },
  { id: "seekh", name: "Seekh kebab", category: "Starters", description: "Minced lamb, green chilli", pricePaise: 39_000, diet: "non_veg", available: true },
  { id: "dal-tadka", name: "Dal tadka", category: "Mains", description: "Tempered yellow lentils", pricePaise: 28_000, diet: "veg", available: true },
  { id: "paneer-butter", name: "Paneer butter masala", category: "Mains", description: "Tomato gravy, kasuri methi", pricePaise: 44_000, diet: "veg", available: true },
  { id: "butter-chicken", name: "Butter chicken", category: "Mains", description: "Tandoori chicken, butter tomato gravy", pricePaise: 48_000, diet: "non_veg", available: true },
  { id: "veg-biryani", name: "Vegetable biryani", category: "Mains", description: "Basmati, saffron, raita", pricePaise: 36_000, diet: "veg", available: true },
  { id: "chicken-biryani", name: "Chicken biryani", category: "Mains", description: "Basmati, saffron, raita", pricePaise: 42_000, diet: "non_veg", available: true },
  { id: "dal-makhani", name: "Dal makhani", category: "Mains", description: "Slow black lentils, cream", pricePaise: 32_000, diet: "veg", available: true },
  { id: "garlic-naan", name: "Garlic naan", category: "Breads", description: "Tandoor bread, garlic butter", pricePaise: 9_000, diet: "veg", available: true },
  { id: "tandoori-roti", name: "Tandoori roti", category: "Breads", description: "Whole wheat", pricePaise: 5_000, diet: "veg", available: true },
  { id: "masala-chai", name: "Masala chai", category: "Drinks", description: "Ginger, cardamom", pricePaise: 8_000, diet: "veg", available: true },
  { id: "sweet-lassi", name: "Sweet lassi", category: "Drinks", description: "Chilled yogurt", pricePaise: 12_000, diet: "veg", available: true },
  { id: "gulab-jamun", name: "Gulab jamun", category: "Dessert", description: "Two pieces, warm syrup", pricePaise: 14_000, diet: "veg", available: true },
  { id: "mango-season", name: "Seasonal mango", category: "Dessert", description: "Alphonso, when in season", pricePaise: 20_000, diet: "veg", available: false },
];
