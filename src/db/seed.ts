import type { Category, CategoryGroup, CategoryKind, Lang, VaultData } from '../domain/types';
import { nowISO } from '../domain/dates';

export interface SeedCategory {
  id: string;
  names: Record<Lang, string>;
  icon?: string;
  /** Included in the "minimal" template. */
  essential?: boolean;
}

export interface SeedGroup {
  id: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  names: Record<Lang, string>;
  essential?: boolean;
  categories: SeedCategory[];
}

const n = (en: string, ru: string): Record<Lang, string> => ({ en, ru });
const R = true; // rollover by default (discretionary groups)

export const SEED_GROUPS: SeedGroup[] = [
  {
    id: 'housing', kind: 'expense', color: '#6e8b74', icon: 'Home', essential: true,
    names: n('Housing', 'Жильё'),
    categories: [
      { id: 'housing.rent', names: n('Rent', 'Аренда жилья'), icon: 'KeyRound', essential: true },
      { id: 'housing.electricity', names: n('Electricity', 'Электричество'), icon: 'Zap', essential: true },
      { id: 'housing.gas', names: n('Gas', 'Газ') },
      { id: 'housing.water', names: n('Water', 'Вода'), icon: 'Droplets', essential: true },
      { id: 'housing.heating', names: n('Heating', 'Отопление') },
      { id: 'housing.waste', names: n('Waste removal', 'Вывоз мусора') },
      { id: 'housing.internet', names: n('Internet', 'Интернет'), icon: 'Wifi', essential: true },
      { id: 'housing.mobile', names: n('Mobile phone', 'Мобильная связь'), icon: 'Smartphone', essential: true },
      { id: 'housing.hoa', names: n('HOA / building fees', 'Взносы на содержание дома') },
      { id: 'housing.propertyTax', names: n('Property tax', 'Налог на имущество') },
      { id: 'housing.maintenance', names: n('Maintenance', 'Обслуживание жилья'), essential: true },
      { id: 'housing.repairs', names: n('Repairs', 'Ремонт'), icon: 'Hammer' },
      { id: 'housing.cleaning', names: n('Cleaning', 'Уборка') },
      { id: 'housing.security', names: n('Security', 'Охрана') },
    ],
  },
  {
    id: 'groceries', kind: 'expense', color: '#4f9d69', icon: 'ShoppingCart', essential: true,
    names: n('Groceries', 'Продукты'),
    categories: [
      { id: 'groceries.supermarket', names: n('Supermarket', 'Супермаркет'), icon: 'ShoppingCart', essential: true },
      { id: 'groceries.market', names: n('Local market', 'Рынок') },
      { id: 'groceries.convenience', names: n('Convenience store', 'Магазин у дома'), essential: true },
      { id: 'groceries.specialty', names: n('Specialty food', 'Деликатесы') },
      { id: 'groceries.household', names: n('Household supplies', 'Товары для дома'), essential: true },
      { id: 'groceries.bulk', names: n('Wholesale', 'Оптовые закупки') },
    ],
  },
  {
    id: 'dining', kind: 'expense', color: '#d98e4a', icon: 'UtensilsCrossed', essential: true,
    names: n('Dining & Coffee', 'Кафе и рестораны'),
    categories: [
      { id: 'dining.restaurants', names: n('Restaurants', 'Рестораны'), essential: true },
      { id: 'dining.cafes', names: n('Cafes', 'Кафе') },
      { id: 'dining.coffee', names: n('Coffee shops', 'Кофейни'), icon: 'Coffee' },
      { id: 'dining.fastfood', names: n('Fast food', 'Фастфуд'), essential: true },
      { id: 'dining.delivery', names: n('Food delivery', 'Доставка еды') },
      { id: 'dining.bakery', names: n('Bakeries', 'Пекарни'), icon: 'Croissant' },
      { id: 'dining.workLunch', names: n('Work lunches', 'Бизнес-ланчи') },
      { id: 'dining.snacks', names: n('Snacks', 'Перекусы') },
      { id: 'dining.bars', names: n('Bars & pubs', 'Бары и пабы') },
    ],
  },
  {
    id: 'alcohol', kind: 'expense', color: '#a8677a', icon: 'Wine',
    names: n('Alcohol & Tobacco', 'Алкоголь и табак'),
    categories: [
      { id: 'alcohol.spirits', names: n('Wine & spirits', 'Вино и крепкий алкоголь') },
      { id: 'alcohol.beer', names: n('Beer', 'Пиво') },
      { id: 'alcohol.tobacco', names: n('Tobacco & vape', 'Табак и вейпы'), icon: 'Cigarette' },
    ],
  },
  {
    id: 'transport', kind: 'expense', color: '#4a7fa5', icon: 'Bus', essential: true,
    names: n('Transport', 'Транспорт'),
    categories: [
      { id: 'transport.transit', names: n('Public transit', 'Общественный транспорт'), icon: 'Bus', essential: true },
      { id: 'transport.pass', names: n('Transit pass', 'Проездной') },
      { id: 'transport.taxi', names: n('Taxi & rideshare', 'Такси и каршеринг'), icon: 'CarFront', essential: true },
      { id: 'transport.fuel', names: n('Fuel', 'Топливо'), icon: 'Fuel', essential: true },
      { id: 'transport.ev', names: n('EV charging', 'Зарядка электромобиля'), icon: 'PlugZap' },
      { id: 'transport.parking', names: n('Parking', 'Парковка'), icon: 'CircleParking', essential: true },
      { id: 'transport.tolls', names: n('Tolls', 'Платные дороги') },
      { id: 'transport.carMaintenance', names: n('Car maintenance', 'Обслуживание авто'), icon: 'Wrench', essential: true },
      { id: 'transport.carWash', names: n('Car wash', 'Автомойка') },
      { id: 'transport.carRegistration', names: n('Registration & inspection', 'Регистрация и техосмотр') },
      { id: 'transport.vehicleTax', names: n('Vehicle tax', 'Транспортный налог') },
      { id: 'transport.bike', names: n('Bike & scooter share', 'Велопрокат и самокаты'), icon: 'Bike' },
    ],
  },
  {
    id: 'shopping', kind: 'expense', color: '#b07aa1', icon: 'ShoppingBag', essential: true,
    names: n('Shopping', 'Покупки'),
    categories: [
      { id: 'shopping.clothing', names: n('Clothing', 'Одежда'), icon: 'Shirt', essential: true },
      { id: 'shopping.shoes', names: n('Shoes', 'Обувь') },
      { id: 'shopping.accessories', names: n('Accessories', 'Аксессуары') },
      { id: 'shopping.jewelry', names: n('Jewelry & watches', 'Украшения и часы'), icon: 'Gem' },
      { id: 'shopping.electronics', names: n('Electronics', 'Электроника'), icon: 'Plug', essential: true },
      { id: 'shopping.computers', names: n('Computers', 'Компьютеры'), icon: 'Laptop' },
      { id: 'shopping.phones', names: n('Phones', 'Смартфоны'), icon: 'Smartphone' },
      { id: 'shopping.furniture', names: n('Furniture', 'Мебель'), icon: 'Armchair' },
      { id: 'shopping.decor', names: n('Home decor', 'Декор для дома'), icon: 'Lamp' },
      { id: 'shopping.kitchenware', names: n('Kitchenware', 'Посуда и кухня'), icon: 'CookingPot' },
      { id: 'shopping.books', names: n('Books & media', 'Книги и медиа'), icon: 'BookOpen' },
      { id: 'shopping.hobby', names: n('Hobby supplies', 'Товары для хобби'), icon: 'Palette' },
      { id: 'shopping.marketplaces', names: n('Online marketplaces', 'Маркетплейсы'), icon: 'Package', essential: true },
    ],
  },
  {
    id: 'health', kind: 'expense', color: '#c2553f', icon: 'HeartPulse', essential: true,
    names: n('Health', 'Здоровье'),
    categories: [
      { id: 'health.doctor', names: n('Doctor visits', 'Врачи'), icon: 'Stethoscope', essential: true },
      { id: 'health.dental', names: n('Dental', 'Стоматология') },
      { id: 'health.pharmacy', names: n('Pharmacy', 'Аптека'), icon: 'Pill', essential: true },
      { id: 'health.labs', names: n('Lab tests', 'Анализы'), icon: 'TestTube' },
      { id: 'health.vision', names: n('Vision & glasses', 'Зрение и очки'), icon: 'Glasses' },
      { id: 'health.physio', names: n('Physiotherapy', 'Физиотерапия') },
      { id: 'health.mental', names: n('Mental health', 'Психотерапия'), icon: 'Brain' },
      { id: 'health.supplements', names: n('Supplements & vitamins', 'Витамины и добавки') },
      { id: 'health.devices', names: n('Medical devices', 'Медтехника') },
      { id: 'health.hospital', names: n('Hospital', 'Стационар'), icon: 'Hospital' },
    ],
  },
  {
    id: 'fitness', kind: 'expense', color: '#5a9e8f', icon: 'Dumbbell',
    names: n('Fitness & Sport', 'Спорт и фитнес'),
    categories: [
      { id: 'fitness.gym', names: n('Gym', 'Тренажёрный зал') },
      { id: 'fitness.classes', names: n('Fitness classes', 'Групповые занятия') },
      { id: 'fitness.equipment', names: n('Sports equipment', 'Спортинвентарь') },
      { id: 'fitness.clubs', names: n('Club memberships', 'Членство в клубах') },
      { id: 'fitness.outdoor', names: n('Outdoor activities', 'Активный отдых'), icon: 'Mountain' },
    ],
  },
  {
    id: 'personal', kind: 'expense', color: '#c98ba0', icon: 'Scissors', essential: true,
    names: n('Personal Care', 'Уход за собой'),
    categories: [
      { id: 'personal.haircut', names: n('Haircut & barber', 'Парикмахерская'), icon: 'Scissors', essential: true },
      { id: 'personal.cosmetics', names: n('Cosmetics', 'Косметика') },
      { id: 'personal.skincare', names: n('Skincare', 'Уход за кожей') },
      { id: 'personal.spa', names: n('Spa & massage', 'Спа и массаж') },
      { id: 'personal.nails', names: n('Nails', 'Маникюр и педикюр') },
      { id: 'personal.laundry', names: n('Laundry & dry cleaning', 'Прачечная и химчистка') },
      { id: 'personal.tailoring', names: n('Tailoring', 'Ателье') },
    ],
  },
  {
    id: 'family', kind: 'expense', color: '#7e9b4e', icon: 'Baby', essential: true,
    names: n('Family & Kids', 'Семья и дети'),
    categories: [
      { id: 'family.childcare', names: n('Childcare', 'Присмотр за детьми'), essential: true },
      { id: 'family.babysitter', names: n('Babysitter', 'Няня') },
      { id: 'family.schoolFees', names: n('School fees', 'Плата за школу'), essential: true },
      { id: 'family.schoolSupplies', names: n('School supplies', 'Школьные принадлежности') },
      { id: 'family.uniforms', names: n('Uniforms', 'Школьная форма') },
      { id: 'family.kidsClasses', names: n('Kids classes', 'Секции и кружки'), essential: true },
      { id: 'family.toys', names: n('Toys', 'Игрушки'), icon: 'ToyBrick' },
      { id: 'family.camp', names: n('Kids camp', 'Детский лагерь') },
      { id: 'family.childSupport', names: n('Child support', 'Алименты') },
      { id: 'family.other', names: n('Kids — other', 'Дети — прочее') },
    ],
  },
  {
    id: 'pets', kind: 'expense', color: '#9c7a54', icon: 'PawPrint',
    names: n('Pets', 'Питомцы'),
    categories: [
      { id: 'pets.food', names: n('Pet food', 'Корм') },
      { id: 'pets.vet', names: n('Vet', 'Ветеринар') },
      { id: 'pets.meds', names: n('Pet medication', 'Лекарства для питомцев') },
      { id: 'pets.grooming', names: n('Grooming', 'Груминг') },
      { id: 'pets.boarding', names: n('Boarding', 'Передержка') },
      { id: 'pets.supplies', names: n('Pet supplies', 'Товары для питомцев') },
      { id: 'pets.other', names: n('Pets — other', 'Питомцы — прочее') },
    ],
  },
  {
    id: 'entertainment', kind: 'expense', color: '#7c6bb0', icon: 'Clapperboard', essential: true,
    names: n('Entertainment', 'Развлечения'),
    categories: [
      { id: 'entertainment.streaming', names: n('Streaming video', 'Видеосервисы'), icon: 'Tv' },
      { id: 'entertainment.music', names: n('Music', 'Музыка'), icon: 'Music' },
      { id: 'entertainment.cinema', names: n('Cinema', 'Кино'), icon: 'Film', essential: true },
      { id: 'entertainment.theater', names: n('Theater & concerts', 'Театр и концерты'), icon: 'Ticket' },
      { id: 'entertainment.games', names: n('Games', 'Игры'), icon: 'Gamepad2' },
      { id: 'entertainment.hobbies', names: n('Hobbies', 'Хобби'), icon: 'Palette' },
      { id: 'entertainment.museums', names: n('Museums & exhibitions', 'Музеи и выставки'), icon: 'Landmark' },
      { id: 'entertainment.events', names: n('Events', 'Мероприятия'), icon: 'PartyPopper' },
      { id: 'entertainment.nightlife', names: n('Nightlife', 'Ночные клубы') },
    ],
  },
  {
    id: 'subscriptions', kind: 'expense', color: '#5b7db1', icon: 'MonitorSmartphone', essential: true,
    names: n('Subscriptions & Digital', 'Подписки и цифровые сервисы'),
    categories: [
      { id: 'subscriptions.software', names: n('Software', 'Программы'), icon: 'AppWindow', essential: true },
      { id: 'subscriptions.cloud', names: n('Cloud storage', 'Облачное хранилище'), icon: 'Cloud', essential: true },
      { id: 'subscriptions.ai', names: n('AI tools', 'ИИ-сервисы'), icon: 'Sparkles' },
      { id: 'subscriptions.news', names: n('News & magazines', 'Новости и журналы'), icon: 'Newspaper' },
      { id: 'subscriptions.hosting', names: n('Domain & hosting', 'Домены и хостинг'), icon: 'Server' },
      { id: 'subscriptions.memberships', names: n('Memberships', 'Подписки и членства'), icon: 'BadgeCheck' },
      { id: 'subscriptions.apps', names: n('App purchases', 'Покупки в приложениях'), icon: 'Smartphone' },
    ],
  },
  {
    id: 'education', kind: 'expense', color: '#3f8e9e', icon: 'GraduationCap',
    names: n('Education', 'Образование'),
    categories: [
      { id: 'education.courses', names: n('Courses', 'Курсы') },
      { id: 'education.tuition', names: n('Tuition', 'Обучение') },
      { id: 'education.certifications', names: n('Certifications', 'Сертификации'), icon: 'Award' },
      { id: 'education.textbooks', names: n('Textbooks', 'Учебники'), icon: 'BookOpen' },
      { id: 'education.languages', names: n('Language learning', 'Изучение языков'), icon: 'Languages' },
      { id: 'education.workshops', names: n('Workshops', 'Воркшопы') },
      { id: 'education.exams', names: n('Exams', 'Экзамены'), icon: 'ClipboardCheck' },
    ],
  },
  {
    id: 'travel', kind: 'expense', color: '#d4a03c', icon: 'Plane',
    names: n('Travel', 'Путешествия'),
    categories: [
      { id: 'travel.flights', names: n('Flights', 'Авиабилеты'), icon: 'Plane' },
      { id: 'travel.trains', names: n('Trains', 'Поезда'), icon: 'TrainFront' },
      { id: 'travel.buses', names: n('Buses', 'Автобусы'), icon: 'Bus' },
      { id: 'travel.hotels', names: n('Hotels', 'Отели'), icon: 'Hotel' },
      { id: 'travel.apartments', names: n('Short-term rentals', 'Квартиры посуточно'), icon: 'BedDouble' },
      { id: 'travel.carRental', names: n('Car rental', 'Аренда авто'), icon: 'Car' },
      { id: 'travel.food', names: n('Travel food', 'Еда в поездке'), icon: 'UtensilsCrossed' },
      { id: 'travel.tours', names: n('Tours & activities', 'Экскурсии и развлечения'), icon: 'Map' },
      { id: 'travel.visas', names: n('Visas & documents', 'Визы и документы'), icon: 'Stamp' },
      { id: 'travel.souvenirs', names: n('Souvenirs', 'Сувениры'), icon: 'Gift' },
      { id: 'travel.transfers', names: n('Airport transfers', 'Трансферы'), icon: 'CarTaxiFront' },
    ],
  },
  {
    id: 'work', kind: 'expense', color: '#6b7c8c', icon: 'Briefcase',
    names: n('Work & Business', 'Работа и бизнес'),
    categories: [
      { id: 'work.coworking', names: n('Coworking', 'Коворкинг') },
      { id: 'work.contractors', names: n('Contractors', 'Подрядчики') },
      { id: 'work.marketing', names: n('Marketing', 'Реклама и маркетинг'), icon: 'Megaphone' },
      { id: 'work.businessTravel', names: n('Business travel', 'Командировки'), icon: 'Plane' },
      { id: 'work.dues', names: n('Professional dues', 'Профессиональные взносы') },
      { id: 'work.equipment', names: n('Business equipment', 'Оборудование для работы'), icon: 'Laptop' },
      { id: 'work.processing', names: n('Payment processing fees', 'Комиссии платёжных систем'), icon: 'CreditCard' },
    ],
  },
  {
    id: 'gifts', kind: 'expense', color: '#c77b5c', icon: 'Gift', essential: true,
    names: n('Gifts & Giving', 'Подарки и помощь'),
    categories: [
      { id: 'gifts.gifts', names: n('Gifts', 'Подарки'), icon: 'Gift', essential: true },
      { id: 'gifts.flowers', names: n('Flowers', 'Цветы'), icon: 'Flower2' },
      { id: 'gifts.donations', names: n('Donations & charity', 'Благотворительность'), icon: 'HeartHandshake', essential: true },
      { id: 'gifts.familySupport', names: n('Family support', 'Помощь родственникам'), icon: 'Users' },
      { id: 'gifts.remittances', names: n('Remittances', 'Денежные переводы'), icon: 'Send' },
      { id: 'gifts.religious', names: n('Religious giving', 'Пожертвования') },
    ],
  },
  {
    id: 'insurance', kind: 'expense', color: '#647e8a', icon: 'ShieldCheck', essential: true,
    names: n('Insurance', 'Страхование'),
    categories: [
      { id: 'insurance.auto', names: n('Auto insurance', 'Автострахование'), icon: 'Car', essential: true },
      { id: 'insurance.home', names: n('Home insurance', 'Страхование жилья'), icon: 'Home' },
      { id: 'insurance.health', names: n('Health insurance', 'Медицинская страховка'), icon: 'HeartPulse', essential: true },
      { id: 'insurance.life', names: n('Life insurance', 'Страхование жизни'), icon: 'Heart' },
      { id: 'insurance.travel', names: n('Travel insurance', 'Страховка путешествий'), icon: 'Plane' },
      { id: 'insurance.pet', names: n('Pet insurance', 'Страхование питомцев'), icon: 'PawPrint' },
      { id: 'insurance.other', names: n('Other insurance', 'Прочее страхование') },
    ],
  },
  {
    id: 'financial', kind: 'expense', color: '#8a8f98', icon: 'Landmark', essential: true,
    names: n('Financial & Fees', 'Финансы и комиссии'),
    categories: [
      { id: 'financial.bankFees', names: n('Bank fees', 'Банковские комиссии'), icon: 'Landmark', essential: true },
      { id: 'financial.cardFees', names: n('Card fees', 'Обслуживание карт'), icon: 'CreditCard' },
      { id: 'financial.interestPaid', names: n('Interest paid', 'Проценты по кредитам'), icon: 'Percent', essential: true },
      { id: 'financial.lateFees', names: n('Late fees & penalties', 'Штрафы и пени') },
      { id: 'financial.fx', names: n('Currency exchange', 'Обмен валюты'), icon: 'RefreshCw' },
      { id: 'financial.investmentFees', names: n('Investment fees', 'Комиссии брокера'), icon: 'TrendingUp' },
      { id: 'financial.accounting', names: n('Accounting & tax prep', 'Бухгалтерия и налоги'), icon: 'Calculator' },
      { id: 'financial.taxes', names: n('Taxes', 'Налоги'), icon: 'Receipt', essential: true },
      { id: 'financial.legal', names: n('Legal', 'Юридические услуги'), icon: 'Scale' },
    ],
  },
  {
    id: 'savings', kind: 'savings', color: '#2f8f6b', icon: 'PiggyBank', essential: true,
    names: n('Savings & Investments', 'Накопления и инвестиции'),
    categories: [
      { id: 'savings.emergency', names: n('Emergency fund', 'Резервный фонд'), essential: true },
      { id: 'savings.vacation', names: n('Vacation fund', 'Отпуск'), essential: true },
      { id: 'savings.home', names: n('Home down payment', 'Первый взнос за жильё') },
      { id: 'savings.retirement', names: n('Retirement', 'Пенсионные накопления'), essential: true },
      { id: 'savings.brokerage', names: n('Brokerage', 'Брокерский счёт'), icon: 'TrendingUp' },
      { id: 'savings.crypto', names: n('Crypto', 'Криптовалюта'), icon: 'Bitcoin' },
      { id: 'savings.education', names: n('Education fund', 'Накопления на обучение'), icon: 'GraduationCap' },
      { id: 'savings.other', names: n('Other savings', 'Прочие накопления') },
    ],
  },
  {
    id: 'misc', kind: 'expense', color: '#9aa39c', icon: 'MoreHorizontal', essential: true,
    names: n('Miscellaneous', 'Разное'),
    categories: [
      { id: 'misc.uncategorized', names: n('Uncategorized', 'Без категории'), icon: 'CircleHelp', essential: true },
      { id: 'misc.other', names: n('Other', 'Прочее'), icon: 'MoreHorizontal', essential: true },
    ],
  },
  {
    id: 'salary', kind: 'income', color: '#2f8f6b', icon: 'Wallet', essential: true,
    names: n('Salary', 'Зарплата'),
    categories: [
      { id: 'salary.base', names: n('Base salary', 'Оклад'), icon: 'Wallet', essential: true },
      { id: 'salary.bonus', names: n('Bonus', 'Премия'), essential: true },
      { id: 'salary.overtime', names: n('Overtime', 'Сверхурочные') },
      { id: 'salary.commission', names: n('Commission', 'Комиссионные') },
      { id: 'salary.tips', names: n('Tips', 'Чаевые') },
      { id: 'salary.13th', names: n('13th salary', 'Тринадцатая зарплата') },
      { id: 'salary.leave', names: n('Paid leave', 'Отпускные') },
      { id: 'salary.severance', names: n('Severance', 'Выходное пособие') },
    ],
  },
  {
    id: 'freelance', kind: 'income', color: '#3f8e9e', icon: 'Laptop', essential: true,
    names: n('Freelance & Business', 'Фриланс и бизнес'),
    categories: [
      { id: 'freelance.clients', names: n('Client payments', 'Оплата клиентов'), icon: 'Laptop', essential: true },
      { id: 'freelance.consulting', names: n('Consulting', 'Консалтинг') },
      { id: 'freelance.sales', names: n('Product sales', 'Продажи товаров'), icon: 'ShoppingBag' },
      { id: 'freelance.royalties', names: n('Royalties', 'Роялти') },
      { id: 'freelance.affiliate', names: n('Ads & affiliate', 'Реклама и партнёрки'), icon: 'Megaphone' },
      { id: 'freelance.grants', names: n('Grants', 'Гранты') },
    ],
  },
  {
    id: 'investments', kind: 'income', color: '#d4a03c', icon: 'TrendingUp', essential: true,
    names: n('Investments', 'Инвестиции'),
    categories: [
      { id: 'investments.dividends', names: n('Dividends', 'Дивиденды'), icon: 'TrendingUp', essential: true },
      { id: 'investments.interest', names: n('Interest', 'Проценты по вкладам'), icon: 'Percent', essential: true },
      { id: 'investments.gains', names: n('Capital gains', 'Прирост капитала') },
      { id: 'investments.crypto', names: n('Crypto gains', 'Доход от крипты'), icon: 'Bitcoin' },
      { id: 'investments.rental', names: n('Rental income', 'Доход от аренды'), icon: 'Building2' },
      { id: 'investments.p2p', names: n('P2P income', 'P2P-доход') },
    ],
  },
  {
    id: 'benefits', kind: 'income', color: '#5b7db1', icon: 'Landmark', essential: true,
    names: n('Benefits & Government', 'Пособия и выплаты'),
    categories: [
      { id: 'benefits.pension', names: n('Pension', 'Пенсия'), icon: 'Landmark' },
      { id: 'benefits.child', names: n('Child benefit', 'Пособие на детей'), icon: 'Baby', essential: true },
      { id: 'benefits.unemployment', names: n('Unemployment', 'Пособие по безработице') },
      { id: 'benefits.disability', names: n('Disability', 'Пособие по инвалидности') },
      { id: 'benefits.subsidies', names: n('Subsidies', 'Субсидии') },
      { id: 'benefits.taxRefund', names: n('Tax refund', 'Возврат налогов'), icon: 'Receipt', essential: true },
      { id: 'benefits.stipend', names: n('Student stipend', 'Стипендия'), icon: 'GraduationCap' },
    ],
  },
  {
    id: 'otherIncome', kind: 'income', color: '#7c6bb0', icon: 'Coins', essential: true,
    names: n('Other Income', 'Прочие доходы'),
    categories: [
      { id: 'otherIncome.gifts', names: n('Gifts received', 'Подарки'), icon: 'Gift' },
      { id: 'otherIncome.refunds', names: n('Refunds & reimbursements', 'Возвраты и компенсации'), icon: 'RotateCcw', essential: true },
      { id: 'otherIncome.cashback', names: n('Cashback', 'Кэшбэк'), icon: 'BadgePercent', essential: true },
      { id: 'otherIncome.sale', names: n('Sale of items', 'Продажа вещей'), icon: 'Tag' },
      { id: 'otherIncome.sideGig', names: n('Side gig', 'Подработка'), icon: 'Briefcase', essential: true },
      { id: 'otherIncome.inheritance', names: n('Inheritance', 'Наследство') },
      { id: 'otherIncome.other', names: n('Other income', 'Прочий доход'), icon: 'MoreHorizontal', essential: true },
    ],
  },
];

const groupNames: Record<string, Record<Lang, string>> = {};
const categoryNames: Record<string, Record<Lang, string>> = {};
const categoryIconOverride: Record<string, string> = {};
for (const g of SEED_GROUPS) {
  groupNames[g.id] = g.names;
  for (const c of g.categories) {
    categoryNames[c.id] = c.names;
    if (c.icon) categoryIconOverride[c.id] = c.icon;
  }
}

export const SAVINGS_PURPOSE_IDS = new Set(
  SEED_GROUPS.find((g) => g.id === 'savings')?.categories.map((c) => c.id) ?? [],
);

export function groupLabel(group: CategoryGroup, lang: Lang): string {
  return group.name ?? groupNames[group.id]?.[lang] ?? group.id;
}

export function categoryLabel(cat: Category, lang: Lang): string {
  return cat.name ?? categoryNames[cat.id]?.[lang] ?? cat.id;
}

export function categoryIconName(cat: Category | undefined, group: CategoryGroup | undefined): string {
  if (cat?.icon) return cat.icon;
  return categoryIconOverride[cat?.id ?? ''] ?? group?.icon ?? 'Tag';
}

export type Template = 'full' | 'minimal';

export function buildCategoryTree(template: Template): { groups: CategoryGroup[]; categories: Category[] } {
  const groups: CategoryGroup[] = [];
  const categories: Category[] = [];
  let gSort = 0;
  let cSort = 0;
  for (const sg of SEED_GROUPS) {
    if (template === 'minimal' && !sg.essential) continue;
    groups.push({
      id: sg.id,
      kind: sg.kind,
      color: sg.color,
      icon: sg.icon,
      sort: gSort++,
    });
    for (const sc of sg.categories) {
      if (template === 'minimal' && !sc.essential) continue;
      categories.push({
        id: sc.id,
        groupId: sg.id,
        kind: sg.kind,
        icon: sc.icon,
        sort: cSort++,
        budgetable: sg.kind === 'expense',
        rollover: sg.kind === 'expense' && R && ['groceries', 'dining', 'shopping', 'personal', 'entertainment', 'travel'].includes(sg.id),
      });
    }
  }
  return { groups, categories };
}

export function createEmptyVault(lang: Lang, baseCurrency: string, template: Template): VaultData {
  const { groups, categories } = buildCategoryTree(template);
  return {
    version: 1,
    settings: {
      lang,
      baseCurrency,
      firstDayOfWeek: 1,
      lockTimeoutMin: 15,
      backupReminderDays: 14,
      createdAt: nowISO(),
    },
    accounts: [],
    groups,
    categories,
    transactions: [],
    budgets: [],
    goals: [],
    rules: [],
    rates: [],
    importBatches: [],
  };
}
