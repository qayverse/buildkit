import type { SystemTemplateVersion } from "./template-catalogue";

function count(
  id: string,
  label: string,
  defaultValue: number,
  min = 1,
  max = 5000,
) {
  return { id, label, defaultValue, min, max, type: "number", required: true };
}
function yes(id: string, label: string, defaultValue = false) {
  return { id, label, type: "boolean", defaultValue };
}
type Field = ReturnType<typeof count> | ReturnType<typeof yes>;
type Branch = [
  condition: string,
  label: string,
  explanation: string,
  eligible?: boolean,
];
function starter(
  id: string,
  title: string,
  industry: string,
  description: string,
  fields: Field[],
  logic: string | Branch[],
  currency = "USD",
  rates: Record<string, number> = {},
): SystemTemplateVersion {
  const rules = typeof logic === "string" ? undefined : logic;
  const check = rules?.some((r) => r[3] !== undefined);
  const kind = check ? "eligibility" : "recommendation";
  const calculated: Record<string, Record<string, string>> = {
    "box-order": {
      nextPack: "max(if(custom,250,50),ceil(quantity/25)*25)",
      shortBy: "max(if(custom,250,50),ceil(quantity/25)*25)-quantity",
    },
    "booking-notice": { shortBy: "max(0,if(custom,10,3)-days)" },
    "wholesale-order": { shortBy: "max(0,if(repeat,10,20)-quantity)" },
  };
  return {
    id,
    title,
    version: "1.0.0",
    industryIds: industry.split(" "),
    description,
    goal: rules ? (check ? "eligibility" : "recommend") : "quote",
    defaultCurrency: currency,
    unit: fields[0]!.label,
    pricingModels: ["package"],
    defaultConfig: {
      schemaVersion: "1.0",
      currency,
      fields,
      validationRules: fields
        .filter((f) => f.type === "number" && f.id !== "weight")
        .map((f) => ({
          id: "whole" + f.id,
          fieldId: f.id,
          condition: "floor(" + f.id + ") == " + f.id,
          message: "Use a whole number.",
        })),
      ...(id === "solar-installation"
        ? {
            validationRules: [
              {
                id: "offered",
                fieldId: "size",
                condition: "size == 3 || size == 5 || size == 8",
                message: "Choose 3, 5 or 8 kW.",
              },
            ],
          }
        : {}),
      derivedVariables: Object.entries({ ...rates, ...calculated[id] }).map(
        ([id, value]) => ({ id, formula: String(value) }),
      ),
      pricing: {
        mode: "formula",
        formula: typeof logic === "string" ? logic : "0",
        decimals: 2,
      },
      ...(rules
        ? {
            decisionRules: rules.map(
              ([condition, label, explanation, eligible], i) => ({
                id: "result" + i,
                condition,
                label,
                explanation,
                outcomeType: check
                  ? eligible
                    ? "eligible"
                    : "ineligible"
                  : "recommend",
              }),
            ),
          }
        : {}),
      results: {
        ...(rules ? { kind } : {}),
        headline: rules ? "Your next step" : "Your estimate",
        showBreakdown: !rules,
        ctaLabel: "Request confirmation",
      },
    },
  };
}
const print = "printing packaging",
  events = "events catering",
  solar = "solar energy",
  shipping = "logistics shipping",
  retail = "retail ecommerce",
  service = "services",
  other = "other";
export const businessStarters = [
  starter(
    "copy-shop",
    "Copy shop with artwork check",
    print,
    "Quote handouts with one setup fee. 100 copies cost $30 before artwork checks.",
    [count("copies", "Copies", 100), yes("proof", "Check artwork (+$5)")],
    "setupFee + copies * copyRate + if(proof,proofFee,0)",
    "USD",
    { setupFee: 10, copyRate: 0.2, proofFee: 5 },
  ),
  starter(
    "box-order",
    "Box order minimum",
    print,
    "Check stock and custom runs in packs of 25. A custom order starts at 250.",
    [count("quantity", "Boxes", 230), yes("custom", "Custom print", true)],
    [
      [
        "custom && quantity < 250",
        "Order 250 boxes",
        "Add {{shortBy}} boxes to meet the custom minimum.",
        false,
      ],
      [
        "!custom && quantity < 50",
        "Order 50 boxes",
        "Add {{shortBy}} boxes to meet the stock minimum.",
        false,
      ],
      [
        "quantity >= if(custom,250,50) && quantity != floor(quantity / 25) * 25",
        "Round up to the next pack",
        "Add {{shortBy}} for a total of {{nextPack}} boxes in packs of 25.",
        false,
      ],
      [
        "quantity >= if(custom,250,50) && quantity == floor(quantity / 25) * 25",
        "Pack size confirmed",
        "Your order meets the minimum and fills whole packs.",
        true,
      ],
    ],
  ),
  starter(
    "label-stock",
    "Label material finder",
    print,
    "Match labels to moisture, outdoor use and writing needs.",
    [
      yes("outside", "Outdoor use"),
      yes("wet", "Exposed to moisture", true),
      yes("write", "Need to write on labels"),
    ],
    [
      [
        "write && (outside || wet)",
        "Request a sample",
        "Check ink compatibility on film first.",
      ],
      [
        "outside && !write",
        "Exterior film",
        "Outdoor conditions need weather resistance.",
      ],
      [
        "!outside && wet && !write",
        "Coated film",
        "Use a moisture-resistant surface indoors.",
      ],
      ["!outside && !wet", "Paper labels", "Dry indoor storage suits paper."],
    ],
  ),
  starter(
    "hall-lighting",
    "Marquee with lighting",
    events,
    "Estimate hall hire and meals for 200 guests at Rs. 650,000 before lighting.",
    [
      count("guests", "Guests", 200, 1, 800),
      yes("lights", "Lighting (+Rs. 25,000)"),
    ],
    "hallFee + guests * mealRate + if(lights,lightingFee,0)",
    "PKR",
    { hallFee: 150000, mealRate: 2500, lightingFee: 25000 },
  ),
  starter(
    "venue-finder",
    "Venue finder",
    events,
    "Choose the smallest suitable hall by seating layout and accessible entry.",
    [
      count("guests", "Guests", 40),
      yes("banquet", "Banquet seating", true),
      yes("accessible", "Accessible entry needed"),
    ],
    [
      [
        "!accessible && guests <= if(banquet,35,60)",
        "Hall A",
        "The smaller hall fits this layout.",
      ],
      [
        "(accessible || guests > if(banquet,35,60)) && guests <= if(banquet,80,120)",
        "Hall B",
        "This larger hall has accessible entry.",
      ],
      [
        "guests > if(banquet,80,120)",
        "Contact the venue",
        "Both halls are too small for this layout.",
      ],
    ],
  ),
  starter(
    "booking-notice",
    "Booking notice check",
    events,
    "Check availability rules before requesting a date. Custom decor needs ten days.",
    [
      count("days", "Days until event", 7, 0),
      yes("custom", "Custom decor", true),
    ],
    [
      [
        "days >= if(custom,10,3)",
        "Request a date",
        "You have enough notice. Availability still needs confirmation.",
        true,
      ],
      [
        "custom && days < 10",
        "Allow ten days",
        "You need {{shortBy}} more days. Consider standard decor.",
        false,
      ],
      [
        "!custom && days < 3",
        "Allow three days",
        "You need {{shortBy}} more days. Contact the venue for exceptions.",
        false,
      ],
    ],
  ),
  starter(
    "solar-installation",
    "Installation package quote",
    solar,
    "Price a chosen 3, 5 or 8 kW system at Rs. 150,000 per kW. Site work excluded.",
    [
      count("size", "System size (3, 5 or 8 kW)", 5, 3, 8),
      yes("battery", "Battery (+Rs. 250,000)"),
    ],
    "size * kilowattRate + if(battery,batteryFee,0)",
    "PKR",
    { kilowattRate: 150000, batteryFee: 250000 },
  ),
  starter(
    "panel-cleaning",
    "Panel cleaning",
    solar,
    "Standard access only. Includes the visit, panel count and optional second array.",
    [count("panels", "Panels", 18), yes("extra", "Second array (+$20)", true)],
    "visitFee + panels * panelRate + if(extra,arrayFee,0)",
    "USD",
    { visitFee: 35, panelRate: 3, arrayFee: 20 },
  ),
  starter(
    "service-routing",
    "Installation support finder",
    solar,
    "Route new enquiries, billing and service requests to the right team.",
    [
      yes("existing", "Existing customer", true),
      yes("billing", "Billing question", true),
    ],
    [
      ["!existing", "Sales", "Discuss your installation with sales."],
      ["existing && billing", "Accounts", "Have your invoice handy."],
      ["existing && !billing", "Service", "Share your installation reference."],
    ],
  ),
  starter(
    "survey-ready",
    "Site survey readiness",
    solar,
    "Check area coverage, permission and documents before requesting a survey.",
    [
      yes("area", "In the service area", true),
      yes("permission", "Have site permission", true),
      yes("statement", "Have a recent bill"),
    ],
    [
      ["!area", "Check coverage", "Ask about service outside the area.", false],
      [
        "area && !permission",
        "Get permission",
        "Confirm site access before booking.",
        false,
      ],
      [
        "area && permission && !statement",
        "Bring a statement",
        "A recent bill is required.",
        false,
      ],
      [
        "area && permission && statement",
        "Ready for a survey",
        "Request a survey date.",
        true,
      ],
    ],
  ),
  starter(
    "parcel-express",
    "Parcel with express option",
    shipping,
    "One delivery zone. A 5 kg parcel costs $28 or $36 express.",
    [
      count("weight", "Weight (kg)", 5, 0.01, 30),
      yes("express", "Express (+$8)"),
    ],
    "dispatchFee + weight * weightRate + if(express,expressFee,0)",
    "USD",
    { dispatchFee: 3, weightRate: 5, expressFee: 8 },
  ),
  starter(
    "freight-quote",
    "Pallet freight",
    shipping,
    "Price pallets in zone A or B, dispatch and a lift per trip.",
    [
      count("pallets", "Pallets", 3, 1, 30),
      yes("zoneB", "Zone B instead of A", true),
      yes("lift", "Tail lift (+$35)", true),
    ],
    "dispatchFee + pallets * if(zoneB,zoneBRate,zoneARate) + if(lift,liftFee,0)",
    "USD",
    { dispatchFee: 20, zoneBRate: 95, zoneARate: 60, liftFee: 35 },
  ),
  starter(
    "delivery-choice",
    "Delivery speed finder",
    shipping,
    "Find the cheapest delivery that meets the deadline. Outer areas need one extra day.",
    [count("days", "Days available", 3, 0), yes("outer", "Outer area")],
    [
      [
        "days >= if(outer,5,4)",
        "Standard ($8)",
        "Standard service meets the deadline.",
      ],
      [
        "days < if(outer,5,4) && days >= if(outer,3,2)",
        "Express ($15)",
        "Standard shipping takes too long.",
      ],
      [
        "days < if(outer,3,2)",
        "Ask about collection",
        "Neither delivery option arrives in time.",
      ],
    ],
  ),
  starter(
    "return-check",
    "Return collection",
    shipping,
    "Check the 14-day collection window and flag items for review.",
    [
      count("days", "Days since delivery", 12, 0),
      yes("custom", "Custom item"),
      yes("damaged", "Damaged item"),
    ],
    [
      [
        "days <= 14 && !custom && !damaged",
        "Request collection",
        "Standard items qualify within 14 days.",
        true,
      ],
      [
        "days > 14 || custom || damaged",
        "Staff review",
        "Please contact the team to check the return.",
        false,
      ],
    ],
  ),
  starter(
    "bulk-packing",
    "Bulk order with packing",
    retail,
    "Quote a bulk order at $20 per item with one optional packing fee.",
    [count("items", "Items", 100), yes("packing", "Packing (+$12)")],
    "items * itemRate + if(packing,packingFee,0)",
    "USD",
    { itemRate: 20, packingFee: 12 },
  ),
  starter(
    "model-finder",
    "Model finder",
    retail,
    "Find a model within budget, with compact and outdoor options.",
    [
      count("budget", "Maximum spend ($)", 110, 0, 100000),
      yes("outdoor", "Water resistance required"),
      yes("compact", "Prefer compact", true),
    ],
    [
      [
        "outdoor && budget >= 120",
        "Outdoor ($120)",
        "This model is water resistant.",
      ],
      [
        "!outdoor && compact && budget >= 100",
        "Compact ($100)",
        "Fits the budget and size preference.",
      ],
      [
        "!outdoor && budget >= 65 && (!compact || budget < 100)",
        "Basic ($65)",
        "The lowest priced indoor option fits.",
      ],
      [
        "budget < if(outdoor,120,65)",
        "No matching model",
        "The required model exceeds your budget.",
      ],
    ],
  ),
  starter(
    "wholesale-order",
    "Wholesale minimum",
    retail,
    "Check minimum quantities for first and repeat orders.",
    [count("quantity", "Items", 8), yes("repeat", "Repeat order", true)],
    [
      [
        "quantity >= if(repeat,10,20)",
        "Minimum met",
        "You can request wholesale pricing.",
        true,
      ],
      [
        "repeat && quantity < 10",
        "Order at least 10",
        "Add {{shortBy}} items for repeat pricing.",
        false,
      ],
      [
        "!repeat && quantity < 20",
        "Order at least 20",
        "Add {{shortBy}} items for first-order pricing.",
        false,
      ],
    ],
  ),
  starter(
    "cleaning-hours",
    "Home cleaning",
    service,
    "Choose regular or deep cleaning with a two-hour minimum.",
    [
      count("hours", "Hours", 3, 1, 24),
      yes("deep", "Deep cleaning", true),
      yes("oven", "Clean oven (+$25)", true),
    ],
    "max(minimumHours,hours) * if(deep,deepRate,regularRate) + if(oven,ovenFee,0)",
    "USD",
    { minimumHours: 2, deepRate: 48, regularRate: 32, ovenFee: 25 },
  ),
  starter(
    "website-package",
    "Website package finder",
    service,
    "Choose a website package by page count and checkout needs.",
    [count("pages", "Pages", 4), yes("checkout", "Online checkout", true)],
    [
      ["pages > 15", "Custom review", "Larger sites need a scope review."],
      ["pages <= 15 && checkout", "Store", "Includes online checkout."],
      ["!checkout && pages <= 5", "Starter", "Fits up to five pages."],
      [
        "!checkout && pages > 5 && pages <= 15",
        "Studio",
        "For six to fifteen pages.",
      ],
    ],
  ),
  starter(
    "consultation",
    "Bookkeeping consultation",
    service,
    "Choose a standard appointment or a specialist for more complex accounts.",
    [
      count("entities", "Businesses", 1),
      count("months", "Months of records", 9),
      yes("payroll", "Includes payroll", true),
    ],
    [
      [
        "entities == 1 && months <= 12 && !payroll",
        "Standard intake",
        "One business with up to a year of records.",
      ],
      [
        "entities > 1 || months > 12 || payroll",
        "Specialist",
        "We need extra time to review your accounts.",
      ],
    ],
  ),
  starter(
    "workshop",
    "Workshop costs",
    other,
    "Instructor fee plus attendance and optional materials per person.",
    [
      count("people", "Attendees", 6, 1, 50),
      yes("supplies", "Materials (+$8 per person)", true),
    ],
    "instructorFee + people * if(supplies,withMaterialsRate,attendanceRate)",
    "USD",
    { instructorFee: 90, withMaterialsRate: 30, attendanceRate: 22 },
  ),
  starter(
    "rental",
    "Equipment rental",
    other,
    "Quote a daily rental and optional delivery. Deposit excluded.",
    [
      count("units", "Units", 2),
      count("days", "Days", 3, 1, 365),
      yes("delivery", "Delivery (+$40)", true),
    ],
    "units * days * dailyRate + if(delivery,deliveryFee,0)",
    "USD",
    { dailyRate: 35, deliveryFee: 40 },
  ),
  starter(
    "membership",
    "Membership comparison",
    other,
    "Choose a plan by visits and guest access.",
    [
      count("visits", "Monthly visits", 6, 1, 100),
      yes("guest", "Bring a guest"),
    ],
    [
      ["guest", "Guest plan ($95)", "This plan includes guest access."],
      [
        "!guest && visits * 12 < 70",
        "Drop-in ($12 per visit)",
        "Paying per visit costs less.",
      ],
      [
        "!guest && visits * 12 >= 70",
        "Unlimited ($70)",
        "Unlimited visits cost less this month.",
      ],
    ],
  ),
  starter(
    "custom-order",
    "Custom order readiness",
    other,
    "Check workshop capacity, measurements and lead time.",
    [
      count("units", "Units", 12),
      count("days", "Days available", 21, 0),
      yes("dimensions", "Measurements ready"),
    ],
    [
      [
        "units > 20 || days < 14",
        "Contact the workshop",
        "Standard orders require at least 14 days and up to 20 units.",
        false,
      ],
      [
        "units <= 20 && days >= 14 && !dimensions",
        "Send dimensions",
        "We need measurements to prepare your quote.",
        false,
      ],
      [
        "units <= 20 && days >= 14 && dimensions",
        "Ready to request",
        "Your order fits the workshop limits.",
        true,
      ],
    ],
  ),
];
