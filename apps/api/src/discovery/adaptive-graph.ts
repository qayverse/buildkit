import type {
  AdaptiveGraphStateDto,
  AdaptiveQuestionDto,
} from '../common/contracts';

export const ADAPTIVE_GRAPH_VERSION = '2026-12-v1';

interface QuestionNode extends AdaptiveQuestionDto {
  when?: (ctx: {
    industryId: string | null;
    answers: Record<string, unknown>;
    prefilled: Record<string, unknown>;
  }) => boolean;
}

const QUESTION_GRAPH: readonly QuestionNode[] = [
  {
    id: 'goal',
    prompt: 'What do your customers need to do?',
    type: 'select',
    required: true,
    options: [
      { value: 'quote', label: 'Get an instant price quote' },
      { value: 'estimate', label: 'Estimate shipping or project cost' },
      { value: 'recommend', label: 'Find the right product or package' },
      { value: 'eligibility', label: 'Check eligibility or minimum order' },
    ],
  },
  {
    id: 'industryId',
    prompt: 'Which industry best describes your business?',
    type: 'select',
    required: true,
    options: [
      { value: 'solar', label: 'Solar & Energy' },
      { value: 'printing', label: 'Printing & Packaging' },
      { value: 'events', label: 'Events & Wedding Marquee' },
      { value: 'logistics', label: 'Logistics & Shipping' },
      { value: 'retail', label: 'Retail & E-commerce' },
      { value: 'services', label: 'Services & Agency' },
      { value: 'other', label: 'Other' },
    ],
  },
  {
    id: 'pricingModel',
    prompt: 'How do you usually calculate prices?',
    type: 'select',
    required: true,
    options: [
      { value: 'per_unit', label: 'Per unit / per item + setup fee' },
      { value: 'tiered', label: 'Volume tiers or weight slabs' },
      { value: 'package', label: 'Fixed packages or tiers' },
    ],
    when: ({ answers }) =>
      answers.goal !== 'recommend' && answers.goal !== 'eligibility',
  },
  {
    id: 'hasRateCard',
    prompt: 'Do you already have a PDF, Excel, or CSV rate card to upload?',
    type: 'boolean',
    required: false,
  },
  {
    id: 'offersBatteries',
    prompt: 'Do you offer battery backup options with solar installations?',
    type: 'boolean',
    required: true,
    when: ({ industryId }) => industryId === 'solar',
  },
  {
    id: 'pricePerKw',
    prompt: 'What is your typical base price per kW?',
    type: 'number',
    required: false,
    unit: 'currency/kW',
    when: ({ industryId }) => industryId === 'solar',
  },
  {
    id: 'hasSetupFee',
    prompt: 'Do you charge a fixed setup or plate fee per print job?',
    type: 'boolean',
    required: true,
    when: ({ industryId }) => industryId === 'printing',
  },
  {
    id: 'includesVenue',
    prompt: 'Do your quotes include marquee/venue charges alongside per-guest food?',
    type: 'boolean',
    required: true,
    when: ({ industryId }) => industryId === 'events',
  },
  {
    id: 'leadChannel',
    prompt: 'Where should qualified customer inquiries be sent?',
    type: 'select',
    required: true,
    options: [
      { value: 'whatsapp', label: 'WhatsApp' },
      { value: 'email', label: 'Email & Studio Inbox' },
      { value: 'both', label: 'Both WhatsApp and Email' },
    ],
  },
  {
    id: 'whatsappNumber',
    prompt: 'Which WhatsApp number should receive customer quotes?',
    type: 'text',
    required: true,
    when: ({ answers }) =>
      answers.leadChannel === 'whatsapp' || answers.leadChannel === 'both',
  },
];

function isAnswered(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  return true;
}

export function evaluateAdaptiveGraph(input: {
  industryId: string | null;
  answers: Record<string, unknown>;
  profileFacts: {
    industryId: string | null;
    countryCode: string | null;
    profile: Record<string, unknown>;
  };
}): AdaptiveGraphStateDto {
  const prefilledFromProfile: Record<string, unknown> = {};
  if (input.profileFacts.industryId) {
    prefilledFromProfile.industryId = input.profileFacts.industryId;
  }
  if (typeof input.profileFacts.profile.whatsappNumber === 'string') {
    prefilledFromProfile.whatsappNumber =
      input.profileFacts.profile.whatsappNumber;
  }

  const effectiveIndustry =
    input.industryId ??
    (typeof input.answers.industryId === 'string'
      ? input.answers.industryId
      : null) ??
    input.profileFacts.industryId ??
    null;

  const mergedAnswers: Record<string, unknown> = {
    ...prefilledFromProfile,
    ...input.answers,
    ...(effectiveIndustry ? { industryId: effectiveIndustry } : {}),
  };

  const nextQuestions: AdaptiveQuestionDto[] = [];
  const skippedQuestionIds: string[] = [];
  let answeredCount = 0;

  for (const node of QUESTION_GRAPH) {
    const applicable = node.when
      ? node.when({
          industryId: effectiveIndustry,
          answers: mergedAnswers,
          prefilled: prefilledFromProfile,
        })
      : true;

    if (!applicable) {
      skippedQuestionIds.push(node.id);
      continue;
    }

    if (isAnswered(mergedAnswers[node.id])) {
      answeredCount += 1;
      if (node.id in prefilledFromProfile && !(node.id in input.answers)) {
        skippedQuestionIds.push(node.id);
      }
      continue;
    }

    nextQuestions.push({
      id: node.id,
      prompt: node.prompt,
      type: node.type,
      ...(node.options ? { options: node.options } : {}),
      required: node.required,
      ...(node.unit ? { unit: node.unit } : {}),
    });
  }

  const readyToRecommend =
    isAnswered(mergedAnswers.goal) && isAnswered(effectiveIndustry);

  return {
    graphVersion: ADAPTIVE_GRAPH_VERSION,
    nextQuestions,
    skippedQuestionIds,
    prefilledFromProfile,
    answeredCount,
    remainingCount: nextQuestions.length,
    readyToRecommend,
  };
}
