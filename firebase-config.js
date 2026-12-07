// إعدادات Firebase — مشروع وعد
export const firebaseConfig = {
  apiKey: "AIzaSyBDG3-EYAS_1fscMS8VP8L3wMBw-w41hWI",
  authDomain: "ghhhh-64622.firebaseapp.com",
  projectId: "ghhhh-64622",
  messagingSenderId: "847460333224",
  appId: "1:847460333224:web:8b328e9660f5fc985d749d"
};

// الإيميلات المسموح لها تدخل لوحة التحكم
export const ADMIN_EMAILS = ["bb3065339@gmail.com"];

export const GOVERNORATES = [
  "القاهرة","الجيزة","الإسكندرية","القليوبية","الدقهلية","الشرقية","المنوفية","الغربية",
  "كفر الشيخ","دمياط","بورسعيد","الإسماعيلية","السويس","شمال سيناء","جنوب سيناء",
  "البحيرة","مطروح","البحر الأحمر","الفيوم","بني سويف","المنيا","أسيوط","سوهاج",
  "قنا","الأقصر","أسوان","الوادي الجديد"
];

export const STATUS_LABELS = {
  new: "جديد",
  confirmed: "تم التأكيد",
  shipped: "تم الشحن",
  done: "تم التسليم",
  canceled: "ملغي"
};

export const money = n => Number(n || 0).toLocaleString("ar-EG") + " جنيه";
