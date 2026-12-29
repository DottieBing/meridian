/**
 * What discovery can look for. Nothing here is tied to a country.
 *   filters    OpenStreetMap tags
 *   overture   Overture categories. A category also covers everything below it, so "lodging" includes hotels.
 *   onlineOnly keep only Overture places that list a website or social page
 */
export const PRESETS = {
  dentist: {
    label: 'Dental clinics', industry: 'healthcare', niche: 'dental',
    filters: ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
    overture: ['dental_clinic'],
  },
  clinic: {
    label: 'Clinics and doctors', industry: 'healthcare', niche: 'clinic',
    filters: ['["amenity"~"^(clinic|doctors)$"]', '["healthcare"~"^(clinic|doctor|centre)$"]'],
    overture: ['primary_care_or_general_clinic', 'pediatric_clinic', 'specialized_health_care', 'urgent_care_clinic', 'walk_in_clinic', 'reproductive_perinatal_and_womens_care'],
  },
  hospital: {
    label: 'Hospitals', industry: 'healthcare', niche: 'hospital',
    filters: ['["amenity"="hospital"]'],
    overture: ['hospital'],
  },
  pharmacy: {
    label: 'Pharmacies', industry: 'healthcare', niche: 'pharmacy',
    filters: ['["amenity"="pharmacy"]'],
    overture: ['pharmacy', 'pharmacy_and_drug_store'],
  },
  therapy: {
    label: 'Physiotherapists, psychologists and therapists', industry: 'healthcare', niche: 'therapy',
    filters: ['["healthcare"~"^(physiotherapist|psychotherapist|alternative|podiatrist|speech_therapist)$"]'],
    overture: ['physical_medicine_and_rehabilitation', 'behavioral_or_mental_health_clinic', 'complementary_and_alternative_medicine'],
  },
  optician: {
    label: 'Opticians', industry: 'healthcare', niche: 'optician',
    filters: ['["shop"="optician"]', '["healthcare"="optometrist"]'],
    overture: ['vision_or_eye_care_clinic', 'eyewear_store'],
  },
  vet: {
    label: 'Vets', industry: 'healthcare', niche: 'veterinary',
    filters: ['["amenity"="veterinary"]'],
    overture: ['veterinary_care'],
  },
  beauty_spa: {
    label: 'Beauty salons and spas', industry: 'health_beauty', niche: 'beauty_spa',
    filters: ['["shop"="beauty"]', '["leisure"="spa"]', '["beauty"~"."]'],
    overture: ['beauty_salon', 'nail_salon', 'skin_care_and_makeup', 'spa', 'massage_therapy', 'eyelash_service', 'eyebrow_service', 'hair_removal'],
  },
  hair: {
    label: 'Hairdressers and barbers', industry: 'health_beauty', niche: 'hair',
    filters: ['["shop"="hairdresser"]'],
    overture: ['hair_salon', 'barber'],
  },
  gym: {
    label: 'Gyms and fitness studios', industry: 'health_beauty', niche: 'fitness',
    filters: ['["leisure"="fitness_centre"]', '["amenity"="gym"]'],
    overture: ['gym', 'fitness_studio', 'fitness_trainer', 'boxing_gym'],
  },
  hotel: {
    label: 'Hotels, guest houses, apartments', industry: 'hospitality', niche: 'accommodation',
    filters: ['["tourism"~"^(hotel|guest_house|apartment|hostel|motel)$"]'],
    overture: ['lodging'],
  },
  restaurant: {
    label: 'Restaurants', industry: 'hospitality', niche: 'restaurant',
    filters: ['["amenity"="restaurant"]'],
    overture: ['restaurant', 'fast_food_restaurant', 'diner', 'bistro', 'gastropub'],
  },
  cafe_bakery: {
    label: 'Cafes and bakeries', industry: 'hospitality', niche: 'cafe',
    filters: ['["amenity"="cafe"]', '["shop"~"^(bakery|pastry|confectionery)$"]'],
    overture: ['cafe', 'bakery', 'dessert_shop', 'coffee_shop', 'patisserie_cake_shop', 'tea_room'],
  },
  events_venue: {
    label: 'Event venues and caterers', industry: 'hospitality', niche: 'events',
    filters: ['["amenity"~"^(events_venue|conference_centre)$"]', '["craft"="caterer"]', '["shop"="party"]'],
    overture: ['event_venue', 'party_and_event_planning', 'caterer'],
  },
  travel: {
    label: 'Travel agencies and tour operators', industry: 'hospitality', niche: 'travel',
    filters: ['["shop"="travel_agency"]', '["office"="travel_agent"]'],
    overture: ['travel_agent', 'tour_operator'],
  },
  law: {
    label: 'Law firms', industry: 'professional_services', niche: 'law',
    filters: ['["office"="lawyer"]'],
    overture: ['attorney_or_law_firm', 'patent_law'],
  },
  accounting: {
    label: 'Accountants and tax advisers', industry: 'professional_services', niche: 'accounting',
    filters: ['["office"~"^(accountant|tax_advisor)$"]'],
    overture: ['accountant', 'bookkeeper', 'tax_service'],
  },
  architect: {
    label: 'Architects, engineers and surveyors', industry: 'professional_services', niche: 'architecture',
    filters: ['["office"~"^(architect|engineer|surveyor)$"]'],
    overture: ['architect', 'architectural_designer', 'engineering_service', 'civil_engineer', 'land_surveying'],
  },
  insurance_finance: {
    label: 'Insurance and financial advisers', industry: 'professional_services', niche: 'finance',
    filters: ['["office"~"^(insurance|financial|financial_advisor)$"]'],
    overture: ['insurance_agency', 'financial_advising', 'investment_management_company'],
  },
  marketing_it: {
    label: 'Marketing, design and IT companies', industry: 'professional_services', niche: 'marketing_it',
    filters: ['["office"~"^(advertising_agency|marketing|graphic_design|it|web_design)$"]'],
    overture: ['advertising_agency', 'marketing_agency', 'internet_marketing_service', 'graphic_designer', 'web_designer', 'software_development', 'it_service_and_computer_repair', 'public_relations'],
  },
  professional: {
    label: 'Professional services (law, accounting, architecture, consulting, insurance)', industry: 'professional_services', niche: null,
    filters: ['["office"~"^(lawyer|accountant|tax_advisor|architect|consulting|insurance)$"]'],
    overture: ['professional_service', 'legal_service', 'accountant', 'architect', 'insurance_agency'],
  },
  real_estate: {
    label: 'Estate agents and property managers', industry: 'real_estate', niche: 'real_estate',
    filters: ['["office"~"^(estate_agent|property_management)$"]'],
    overture: ['real_estate_agent', 'property_management'],
  },
  trades: {
    label: 'Builders, plumbers, electricians and other trades', industry: 'home_services', niche: 'trades',
    filters: ['["craft"~"^(builder|plumber|electrician|roofer|painter|carpenter|hvac|tiler|gardener|locksmith|glaziery)$"]', '["office"="construction_company"]'],
    overture: ['home_service', 'building_or_construction_service', 'builder'],
  },
  cleaning_laundry: {
    label: 'Laundry, dry cleaning and cleaning companies', industry: 'home_services', niche: 'cleaning',
    filters: ['["shop"~"^(laundry|dry_cleaning)$"]', '["craft"="cleaning"]'],
    overture: ['laundry_service', 'cleaning_service', 'carpet_cleaning'],
  },
  car_dealer: {
    label: 'Car and motorcycle dealers', industry: 'automotive', niche: 'dealer',
    filters: ['["shop"~"^(car|motorcycle)$"]'],
    overture: ['auto_dealer', 'motorcycle_dealer'],
  },
  car_repair: {
    label: 'Car repair and parts', industry: 'automotive', niche: 'repair',
    filters: ['["shop"~"^(car_repair|car_parts|tyres)$"]'],
    overture: ['automotive_service', 'motorcycle_service'],
  },
  fashion: {
    label: 'Clothing, shoes and jewellery', industry: 'retail', niche: 'fashion',
    filters: ['["shop"~"^(clothes|shoes|jewelry|bag|boutique|fashion_accessories|tailor)$"]'],
    overture: ['fashion_and_apparel_store', 'second_hand_clothing_store'],
  },
  furniture_home: {
    label: 'Furniture, decor and home stores', industry: 'retail', niche: 'home',
    filters: ['["shop"~"^(furniture|interior_decoration|kitchen|bathroom_furnishing|bed|carpet|curtain|houseware|lighting)$"]'],
    overture: ['furniture_store', 'home_goods_store', 'lighting_store'],
  },
  electronics: {
    label: 'Phones, computers and electronics', industry: 'retail', niche: 'electronics',
    filters: ['["shop"~"^(electronics|computer|mobile_phone|hifi|appliance)$"]'],
    overture: ['electronics_store', 'computer_store', 'mobile_phone_store'],
  },
  shops_with_website: {
    label: 'Shops and brands with a website or social page', industry: 'retail', niche: null,
    filters: ['["shop"]["website"]', '["shop"]["contact:website"]'],
    overture: ['shopping'], onlineOnly: true,
  },
  makers: {
    label: 'Makers and food or drink brands', industry: 'brands', niche: 'makers',
    filters: ['["craft"~"^(brewery|winery|distillery|confectionery|pottery|jeweller|leather|shoemaker|dressmaker)$"]'],
    overture: ['brewery', 'winery', 'distillery', 'cidery', 'clothing_company', 'bags_luggage_company'],
  },
  manufacturer: {
    label: 'Manufacturers and factories', industry: 'brands', niche: 'manufacturing',
    filters: ['["man_made"="works"]["website"]', '["man_made"="works"]["contact:website"]'],
    overture: ['manufacturer', 'industrial_company'],
  },
  creative_individual: {
    label: 'Photographers, artists and creative studios', industry: 'individuals', niche: 'creative',
    filters: ['["craft"~"^(photographer|sculptor|musical_instrument)$"]', '["shop"~"^(photo|photo_studio|tattoo)$"]', '["studio"]'],
    overture: ['photography_service', 'artist_studio', 'commissioned_artist', 'makeup_artist', 'musician', 'dj_service', 'video_film_production', 'body_modification'],
  },
  school: {
    label: 'Private schools and training centres', industry: 'education', niche: 'education',
    filters: ['["amenity"~"^(school|college|kindergarten|language_school|music_school|driving_school|training|prep_school)$"]["website"]', '["amenity"~"^(school|college|kindergarten|language_school|music_school|driving_school|training|prep_school)$"]["contact:website"]'],
    overture: ['place_of_learning', 'educational_service', 'child_care_and_day_care'],
  },
  nonprofit: {
    label: 'Charities, NGOs and associations', industry: 'organisations', niche: 'nonprofit',
    filters: ['["office"~"^(ngo|association|foundation|charity)$"]'],
    overture: ['charity_organization', 'non_governmental_association'],
  },
  religious: {
    label: 'Churches, mosques and places of worship with a website', industry: 'organisations', niche: 'religious',
    filters: ['["amenity"="place_of_worship"]["website"]', '["amenity"="place_of_worship"]["contact:website"]'],
    overture: ['place_of_worship', 'religious_organization'],
  },
  company: {
    label: 'Companies (general offices)', industry: 'companies', niche: null,
    filters: ['["office"="company"]'],
    overture: ['corporate_or_business_office'],
  },
  grocery: {
    label: 'Supermarkets and food shops', industry: 'retail', niche: 'food',
    filters: ['["shop"~"^(supermarket|convenience|greengrocer|butcher|seafood|deli|alcohol|beverages|health_food)$"]'],
    overture: ['food_and_beverage_store', 'convenience_store', 'superstore'],
  },
  gifts_hobby: {
    label: 'Gifts, books, toys, flowers and hobbies', industry: 'retail', niche: 'gifts',
    filters: ['["shop"~"^(gift|books|toys|florist|stationery|art|craft|music|pet|sports|cosmetics|perfumery)$"]'],
    overture: ['flowers_and_gifts_store', 'books_music_and_video_store', 'cards_and_stationery_store', 'arts_crafts_and_hobby_store', 'toy_store', 'animal_and_pet_store', 'cosmetics_and_fragrance_store', 'customized_merchandise_store'],
  },
  logistics: {
    label: 'Delivery, logistics and storage', industry: 'companies', niche: 'logistics',
    filters: ['["office"~"^(courier|logistics|moving_company)$"]', '["shop"="storage_rental"]'],
    overture: ['shipping_or_delivery_service', 'storage_facility'],
  },
  wholesale: {
    label: 'Wholesalers and suppliers', industry: 'companies', niche: 'wholesale',
    filters: ['["shop"="wholesale"]'],
    overture: ['wholesaler', 'supplier_or_distributor'],
  },
  farm: {
    label: 'Farms and agriculture', industry: 'companies', niche: 'agriculture',
    filters: ['["shop"~"^(farm|agrarian)$"]'],
    overture: ['agricultural_service'],
  },
} as const satisfies Record<
  string,
  { label: string; industry: string; niche: string | null; filters: readonly string[]; overture: readonly string[]; onlineOnly?: boolean }
>

export type PresetId = keyof typeof PRESETS
export const isPresetId = (v: string): v is PresetId => Object.hasOwn(PRESETS, v)