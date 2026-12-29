import { Banner, Category, Coupon, FeeSettings, Product, Store } from '../types';

export const DEFAULT_FEES: FeeSettings = {
  deliveryFee: 25,
  freeDeliveryAbove: 299,
  handlingFee: 5,
  smallCartFee: 15,
  smallCartThreshold: 149,
  riderBasePay: 25,
  riderPerKmPay: 8,
};

export const SEED_STORES: Store[] = [
  {
    id: 'store_greenpark',
    name: 'Green Park Hub',
    nameHi: 'ग्रीन पार्क हब',
    area: 'Green Park & Safdarjung',
    areaHi: 'ग्रीन पार्क व सफदरजंग',
    address: 'Plot 14, Main Market Lane, Green Park',
    lat: 28.5594,
    lng: 77.2066,
    radiusKm: 4.5,
    openTime: '06:00',
    closeTime: '23:30',
    active: true,
    avgPackMinutes: 3.2,
  },
  {
    id: 'store_lakeview',
    name: 'Lakeview Hub',
    nameHi: 'लेकव्यू हब',
    area: 'Lakeview & South Market',
    areaHi: 'लेकव्यू व साउथ मार्केट',
    address: 'Block C-22, Lakeview Enclave',
    lat: 28.532,
    lng: 77.241,
    radiusKm: 4.5,
    openTime: '06:00',
    closeTime: '23:30',
    active: true,
    avgPackMinutes: 3.8,
  },
];

export const SEED_CATEGORIES: Category[] = [
  { id: 'cat_veg', name: 'Vegetables', nameHi: 'सब्ज़ियाँ', sortOrder: 1, color: '#DCFCE7', svgType: 'tomato' },
  { id: 'cat_fruit', name: 'Fruits', nameHi: 'फल', sortOrder: 2, color: '#FEF3C7', svgType: 'mango' },
  { id: 'cat_dairy', name: 'Dairy & Eggs', nameHi: 'डेयरी व अंडे', sortOrder: 3, color: '#DBEAFE', svgType: 'milk' },
  { id: 'cat_bakery', name: 'Bread & Bakery', nameHi: 'ब्रेड व बेकरी', sortOrder: 4, color: '#FDE68A', svgType: 'bread' },
  { id: 'cat_atta', name: 'Atta & Rice', nameHi: 'आटा व चावल', sortOrder: 5, color: '#F5E6CC', svgType: 'atta' },
  { id: 'cat_dal', name: 'Dal & Pulses', nameHi: 'दालें', sortOrder: 6, color: '#FFEDD5', svgType: 'dal' },
  { id: 'cat_oil', name: 'Oil & Masala', nameHi: 'तेल व मसाले', sortOrder: 7, color: '#FEE2E2', svgType: 'oil' },
  { id: 'cat_tea', name: 'Tea & Coffee', nameHi: 'चाय व कॉफ़ी', sortOrder: 8, color: '#E7E5E4', svgType: 'tea' },
  { id: 'cat_drinks', name: 'Cold Drinks', nameHi: 'पेय पदार्थ', sortOrder: 9, color: '#CFFAFE', svgType: 'juice' },
  { id: 'cat_snacks', name: 'Snacks', nameHi: 'स्नैक्स', sortOrder: 10, color: '#FCE7F3', svgType: 'chips' },
  { id: 'cat_sweets', name: 'Chocolates', nameHi: 'मिठाई व चॉकलेट', sortOrder: 11, color: '#EDE9FE', svgType: 'chocolate' },
  { id: 'cat_home', name: 'Home Care', nameHi: 'घरेलू सामान', sortOrder: 12, color: '#E0F2FE', svgType: 'soap' },
];

type SeedProdTuple = [
  string, // id
  string, // name
  string, // nameHi
  string, // categoryId
  string, // packSize
  number, // mrp
  number, // price
  string, // shelf
  string, // svgType
  number, // stock store 1
  number, // stock store 2
  boolean? // bestSeller
];

const PROD_ROWS: SeedProdTuple[] = [
  // Vegetables (5)
  ['p01', 'Red Tomatoes', 'लाल टमाटर', 'cat_veg', '500 g', 40, 28, 'A-01', 'tomato', 24, 18, true],
  ['p02', 'Farm Potatoes', 'आलू', 'cat_veg', '1 kg', 45, 34, 'A-02', 'potato', 35, 28, true],
  ['p03', 'Red Onions', 'प्याज़', 'cat_veg', '1 kg', 55, 42, 'A-03', 'onion', 30, 22, true],
  ['p04', 'Fresh Spinach', 'पालक', 'cat_veg', '250 g', 30, 22, 'A-04', 'greens', 18, 12],
  ['p05', 'Green Coriander', 'हरा धनिया', 'cat_veg', '100 g', 20, 12, 'A-05', 'greens', 20, 16],
  // Fruits (5)
  ['p06', 'Ripe Bananas', 'पके केले', 'cat_fruit', '6 pcs', 55, 44, 'B-01', 'banana', 25, 20, true],
  ['p07', 'Crisp Apples', 'सेब', 'cat_fruit', '500 g', 110, 89, 'B-02', 'apple', 16, 14, true],
  ['p08', 'Sweet Mangoes', 'आम', 'cat_fruit', '1 kg', 160, 129, 'B-03', 'mango', 12, 10],
  ['p09', 'Juicy Oranges', 'संतरे', 'cat_fruit', '500 g', 80, 62, 'B-04', 'orange', 18, 15],
  ['p10', 'Fresh Pomegranate', 'अनार', 'cat_fruit', '500 g', 130, 105, 'B-05', 'apple', 10, 9],
  // Dairy & Eggs (5)
  ['p11', 'Full Cream Milk', 'फुल क्रीम दूध', 'cat_dairy', '500 ml', 34, 33, 'C-01', 'milk', 32, 26, true],
  ['p12', 'Fresh Curd Cup', 'ताज़ा दही', 'cat_dairy', '400 g', 40, 36, 'C-02', 'curd', 20, 16, true],
  ['p13', 'Soft Malai Paneer', 'मलाई पनीर', 'cat_dairy', '200 g', 95, 82, 'C-03', 'paneer', 14, 10, true],
  ['p14', 'Salted Butter Block', 'नमकीन मक्खन', 'cat_dairy', '100 g', 60, 56, 'C-04', 'butter', 18, 14],
  ['p15', 'Brown Farm Eggs', 'फार्म अंडे', 'cat_dairy', '6 pcs', 66, 58, 'C-05', 'eggs', 22, 18],
  // Bread & Bakery (5)
  ['p16', 'Whole Wheat Bread', 'ब्राउन ब्रेड', 'cat_bakery', '400 g', 50, 45, 'D-01', 'bread', 18, 14, true],
  ['p17', 'White Sandwich Bread', 'सफ़ेद ब्रेड', 'cat_bakery', '400 g', 42, 38, 'D-02', 'bread', 20, 16],
  ['p18', 'Soft Pav Buns', 'पाव बन्स', 'cat_bakery', '6 pcs', 35, 30, 'D-03', 'bun', 15, 12],
  ['p19', 'Crispy Suji Rusk', 'सूजी रस्क', 'cat_bakery', '300 g', 65, 55, 'D-04', 'biscuit', 14, 10],
  ['p20', 'Classic Butter Cookies', 'बटर कुकीज़', 'cat_bakery', '200 g', 80, 66, 'D-05', 'biscuit', 20, 15],
  // Atta & Rice (5)
  ['p21', 'Chakki Fresh Atta', 'चक्की आटा', 'cat_atta', '5 kg', 265, 229, 'E-01', 'atta', 15, 12, true],
  ['p22', 'Basmati Rice Long Grain', 'बासमती चावल', 'cat_atta', '1 kg', 145, 118, 'E-02', 'rice', 22, 18, true],
  ['p23', 'Fine Sooji Semolina', 'सूजी', 'cat_atta', '500 g', 45, 38, 'E-03', 'atta', 20, 16],
  ['p24', 'Chana Besan Flour', 'चना बेसन', 'cat_atta', '500 g', 70, 58, 'E-04', 'atta', 18, 14],
  ['p25', 'Flattened Rice Poha', 'पोहा', 'cat_atta', '500 g', 55, 44, 'E-05', 'rice', 20, 15],
  // Dal & Pulses (5)
  ['p26', 'Yellow Toor Dal', 'तूर दाल', 'cat_dal', '1 kg', 185, 154, 'F-01', 'dal', 20, 16, true],
  ['p27', 'Moong Dal Split', 'मूंग दाल', 'cat_dal', '500 g', 88, 74, 'F-02', 'dal', 18, 14],
  ['p28', 'Red Masoor Dal', 'मसूर दाल', 'cat_dal', '500 g', 78, 66, 'F-03', 'dal', 16, 12],
  ['p29', 'Chitra Rajma Beans', 'राजमा', 'cat_dal', '500 g', 110, 92, 'F-04', 'dal', 14, 11],
  ['p30', 'Kabuli Chana', 'काबुली चना', 'cat_dal', '500 g', 105, 89, 'F-05', 'dal', 15, 12],
  // Oil & Masala (5)
  ['p31', 'Mustard Cooking Oil', 'सरसों का तेल', 'cat_oil', '1 L', 195, 165, 'G-01', 'oil', 16, 12, true],
  ['p32', 'Refined Sunflower Oil', 'सनफ्लावर तेल', 'cat_oil', '1 L', 165, 139, 'G-02', 'oil', 18, 15],
  ['p33', 'Pure Cow Ghee', 'देसी घी', 'cat_oil', '500 ml', 360, 319, 'G-03', 'oil', 10, 8],
  ['p34', 'Turmeric Powder', 'हल्दी पाउडर', 'cat_oil', '200 g', 75, 62, 'G-04', 'spice', 24, 18],
  ['p35', 'Iodized Table Salt', 'नमक', 'cat_oil', '1 kg', 28, 25, 'G-05', 'salt', 30, 24],
  // Tea & Coffee (5)
  ['p36', 'Assam Leaf Tea', 'असम चाय पत्ती', 'cat_tea', '250 g', 135, 112, 'H-01', 'tea', 20, 16, true],
  ['p37', 'Instant Coffee Jar', 'इंस्टेंट कॉफ़ी', 'cat_tea', '50 g', 165, 142, 'H-02', 'coffee', 14, 10],
  ['p38', 'Refined White Sugar', 'चीनी', 'cat_tea', '1 kg', 56, 48, 'H-03', 'sugar', 28, 22],
  ['p39', 'Natural Jaggery Block', 'देसी गुड़', 'cat_tea', '500 g', 65, 52, 'H-04', 'sugar', 16, 12],
  ['p40', 'Green Tea Bags', 'ग्रीन टी बैग', 'cat_tea', '25 bags', 150, 124, 'H-05', 'tea', 12, 10],
  // Cold Drinks (5)
  ['p41', 'Pure Orange Juice', 'संतरा जूस', 'cat_drinks', '1 L', 120, 99, 'I-01', 'juice', 16, 14],
  ['p42', 'Mango Fruit Drink', 'आम पेय', 'cat_drinks', '1 L', 95, 78, 'I-02', 'juice', 18, 12],
  ['p43', 'Sparkling Lemon Soda', 'लेमन सोडा', 'cat_drinks', '750 ml', 45, 38, 'I-03', 'soda', 22, 18],
  ['p44', 'Mineral Drinking Water', 'पीने का पानी', 'cat_drinks', '1 L', 20, 18, 'I-04', 'water', 40, 32],
  ['p45', 'Rose Lassi Bottle', 'रोज़ लस्सी', 'cat_drinks', '250 ml', 35, 29, 'I-05', 'milk', 16, 12],
  // Snacks (5)
  ['p46', 'Salted Potato Chips', 'नमकीन चिप्स', 'cat_snacks', '90 g', 35, 28, 'J-01', 'chips', 26, 20, true],
  ['p47', 'Masala Instant Noodles', 'मसाला नूडल्स', 'cat_snacks', '280 g', 60, 52, 'J-02', 'noodles', 24, 20, true],
  ['p48', 'Roasted Peanuts', 'भुनी मूंगफली', 'cat_snacks', '200 g', 65, 54, 'J-03', 'nuts', 18, 14],
  ['p49', 'Spiced Bhujia Mix', 'भुजिया मिक्स', 'cat_snacks', '200 g', 70, 58, 'J-04', 'chips', 20, 16],
  ['p50', 'Rolled Oats Pouch', 'ओट्स', 'cat_snacks', '500 g', 110, 89, 'J-05', 'oats', 15, 11],
  // Chocolates & Sweets (5)
  ['p51', 'Dark Chocolate Bar', 'डार्क चॉकलेट', 'cat_sweets', '100 g', 120, 96, 'K-01', 'chocolate', 18, 14, true],
  ['p52', 'Milk Chocolate Pack', 'मिल्क चॉकलेट', 'cat_sweets', '80 g', 85, 72, 'K-02', 'chocolate', 22, 16],
  ['p53', 'Vanilla Ice Cream Tub', 'वनीला आइसक्रीम', 'cat_sweets', '500 ml', 140, 115, 'K-03', 'icecream', 10, 8],
  ['p54', 'California Almonds', 'बादाम', 'cat_sweets', '200 g', 240, 199, 'K-04', 'nuts', 14, 10],
  ['p55', 'Whole Cashew Nuts', 'काजू', 'cat_sweets', '200 g', 260, 219, 'K-05', 'nuts', 12, 9],
  // Home Care (5)
  ['p56', 'Neem Bath Soap', 'नीम नहाने का साबुन', 'cat_home', '3 x 100 g', 105, 89, 'L-01', 'soap', 20, 16],
  ['p57', 'Herbal Hair Shampoo', 'हर्बल शैंपू', 'cat_home', '180 ml', 135, 114, 'L-02', 'shampoo', 15, 12],
  ['p58', 'Fresh Mint Toothpaste', 'मिंट टूथपेस्ट', 'cat_home', '150 g', 95, 79, 'L-03', 'toothpaste', 18, 14],
  ['p59', 'Citrus Dishwash Gel', 'डिशवॉश जेल', 'cat_home', '500 ml', 115, 95, 'L-04', 'detergent', 16, 12],
  ['p60', 'Laundry Detergent Pack', 'डिटर्जेंट पाउडर', 'cat_home', '1 kg', 145, 119, 'L-05', 'detergent', 16, 14],
];

export const SEED_PRODUCTS: Product[] = PROD_ROWS.map((row) => ({
  id: row[0],
  name: row[1],
  nameHi: row[2],
  categoryId: row[3],
  packSize: row[4],
  mrp: row[5],
  price: row[6],
  shelfLocation: row[7],
  svgType: row[8],
  active: true,
  bestSeller: Boolean(row[11]),
  stockByStore: {
    store_greenpark: row[9],
    store_lakeview: row[10],
  },
  updatedAt: new Date().toISOString(),
}));

export const SEED_COUPONS: Coupon[] = [
  {
    code: 'WELCOME50',
    description: 'Flat ₹50 off on orders above ₹199',
    descriptionHi: '₹199 से अधिक के ऑर्डर पर ₹50 की सीधी छूट',
    type: 'flat',
    value: 50,
    minOrder: 199,
    maxDiscount: 50,
    singleUsePerUser: true,
    active: true,
  },
  {
    code: 'FRESH20',
    description: '20% off up to ₹80 on orders above ₹299',
    descriptionHi: '₹299 से अधिक पर 20% छूट (अधिकतम ₹80)',
    type: 'percent',
    value: 20,
    minOrder: 299,
    maxDiscount: 80,
    singleUsePerUser: false,
    active: true,
  },
  {
    code: 'SAVE100',
    description: 'Flat ₹100 off on basket above ₹599',
    descriptionHi: '₹599 से अधिक की टोकरी पर ₹100 की छूट',
    type: 'flat',
    value: 100,
    minOrder: 599,
    maxDiscount: 100,
    singleUsePerUser: false,
    active: true,
  },
];

export const SEED_BANNERS: Banner[] = [
  {
    id: 'banner_welcome',
    title: 'Fresh groceries at your door in 10 minutes',
    titleHi: 'ताज़ा किराना सिर्फ़ 10 मिनट में आपके द्वार पर',
    subtitle: 'Use WELCOME50 for ₹50 off your first basket over ₹199.',
    subtitleHi: '₹199+ की पहली टोकरी पर ₹50 छूट के लिए WELCOME50 लगाएँ।',
    couponCode: 'WELCOME50',
    active: true,
  },
];
