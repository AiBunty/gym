export type DefaultPackage = {
  package_id: string;
  package_name: string;
  package_type: string;
  duration_value: number;
  duration_unit: string;
  total_shakes: number;
  shake_validity: number;
  regular_price: number;
  final_price: number;
  workout_amount: number;
  nutrition_amount: number;
  discount: number;
  effective_from: string;
  active: string;
  display_order: number;
  featured: string;
};

const E = "2027-01-01";
const on = "true";
const off = "false";

export const defaultPackages: DefaultPackage[] = [
  { package_id: "ST_15D", package_name: "15 Days Studio Group", package_type: "studio_group", duration_value: 15, duration_unit: "day", total_shakes: 0, shake_validity: 0, regular_price: 2000, final_price: 2000, workout_amount: 2000, nutrition_amount: 0, discount: 0, effective_from: E, active: on, display_order: 10, featured: off },
  { package_id: "ST_M", package_name: "Monthly Studio Group", package_type: "studio_group", duration_value: 1, duration_unit: "month", total_shakes: 0, shake_validity: 0, regular_price: 3000, final_price: 3000, workout_amount: 3000, nutrition_amount: 0, discount: 0, effective_from: E, active: on, display_order: 11, featured: off },
  { package_id: "ST_Q", package_name: "Quarterly Studio Group", package_type: "studio_group", duration_value: 3, duration_unit: "month", total_shakes: 0, shake_validity: 0, regular_price: 9000, final_price: 7500, workout_amount: 7500, nutrition_amount: 0, discount: 1500, effective_from: E, active: on, display_order: 12, featured: off },
  { package_id: "ST_H", package_name: "Half-Yearly Studio Group", package_type: "studio_group", duration_value: 6, duration_unit: "month", total_shakes: 0, shake_validity: 0, regular_price: 18000, final_price: 14000, workout_amount: 14000, nutrition_amount: 0, discount: 4000, effective_from: E, active: on, display_order: 13, featured: on },
  { package_id: "ON_M", package_name: "Monthly Online Group", package_type: "online_group", duration_value: 1, duration_unit: "month", total_shakes: 0, shake_validity: 0, regular_price: 2500, final_price: 2500, workout_amount: 2500, nutrition_amount: 0, discount: 0, effective_from: E, active: on, display_order: 20, featured: off },
  { package_id: "ON_Q", package_name: "Quarterly Online Group", package_type: "online_group", duration_value: 3, duration_unit: "month", total_shakes: 0, shake_validity: 0, regular_price: 7500, final_price: 6000, workout_amount: 6000, nutrition_amount: 0, discount: 1500, effective_from: E, active: on, display_order: 21, featured: off },
  { package_id: "ON_H", package_name: "Half-Yearly Online Group", package_type: "online_group", duration_value: 6, duration_unit: "month", total_shakes: 0, shake_validity: 0, regular_price: 15000, final_price: 10000, workout_amount: 10000, nutrition_amount: 0, discount: 5000, effective_from: E, active: on, display_order: 22, featured: on },
  { package_id: "PT_STUDIO", package_name: "Studio Personal Training", package_type: "studio_personal", duration_value: 1, duration_unit: "month", total_shakes: 0, shake_validity: 0, regular_price: 10000, final_price: 10000, workout_amount: 10000, nutrition_amount: 0, discount: 0, effective_from: E, active: on, display_order: 30, featured: off },
  { package_id: "PT_ONLINE", package_name: "Online Personal Training", package_type: "online_personal", duration_value: 1, duration_unit: "month", total_shakes: 0, shake_validity: 0, regular_price: 7500, final_price: 7500, workout_amount: 7500, nutrition_amount: 0, discount: 0, effective_from: E, active: on, display_order: 31, featured: off },
  { package_id: "SH_1", package_name: "Single Shake", package_type: "nutrition", duration_value: 1, duration_unit: "day", total_shakes: 1, shake_validity: 1, regular_price: 300, final_price: 300, workout_amount: 0, nutrition_amount: 300, discount: 0, effective_from: E, active: on, display_order: 40, featured: off },
  { package_id: "SH_25", package_name: "25 Shakes", package_type: "nutrition", duration_value: 35, duration_unit: "day", total_shakes: 25, shake_validity: 35, regular_price: 7500, final_price: 6500, workout_amount: 0, nutrition_amount: 6500, discount: 1000, effective_from: E, active: on, display_order: 41, featured: off },
  { package_id: "SH_30", package_name: "30 Shakes", package_type: "nutrition", duration_value: 40, duration_unit: "day", total_shakes: 30, shake_validity: 40, regular_price: 9000, final_price: 7500, workout_amount: 0, nutrition_amount: 7500, discount: 1500, effective_from: E, active: on, display_order: 42, featured: on },
  { package_id: "COMBO_M25", package_name: "1 Month Workout + 25 Shakes", package_type: "combo", duration_value: 1, duration_unit: "month", total_shakes: 25, shake_validity: 35, regular_price: 9500, final_price: 9000, workout_amount: 2500, nutrition_amount: 6500, discount: 500, effective_from: E, active: on, display_order: 50, featured: off },
  { package_id: "COMBO_M30", package_name: "1 Month Workout + 30 Shakes", package_type: "combo", duration_value: 1, duration_unit: "month", total_shakes: 30, shake_validity: 40, regular_price: 10500, final_price: 9500, workout_amount: 2000, nutrition_amount: 7500, discount: 1000, effective_from: E, active: on, display_order: 51, featured: off },
  { package_id: "COMBO_Q75", package_name: "3 Month Workout + 75 Shakes", package_type: "combo", duration_value: 3, duration_unit: "month", total_shakes: 75, shake_validity: 90, regular_price: 27000, final_price: 25000, workout_amount: 5500, nutrition_amount: 19500, discount: 2000, effective_from: E, active: on, display_order: 52, featured: off },
  { package_id: "COMBO_Q90", package_name: "3 Month Workout + 90 Shakes", package_type: "combo", duration_value: 3, duration_unit: "month", total_shakes: 90, shake_validity: 90, regular_price: 30000, final_price: 27500, workout_amount: 5000, nutrition_amount: 22500, discount: 2500, effective_from: E, active: on, display_order: 53, featured: on },
];
