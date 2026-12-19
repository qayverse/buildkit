import type {
  TemplateGoal,
  TemplateRecommendationDto,
} from '../common/contracts';
import { SYSTEM_TEMPLATES } from './template-catalogue';

export function recommendTemplates(input: {
  industryId?: string | null;
  goal?: TemplateGoal;
  pricingModel?: 'per_unit' | 'tiered' | 'package';
  hasRateCard?: boolean;
}): TemplateRecommendationDto[] {
  const industry = input.industryId?.trim().toLowerCase() || null;

  const scored = SYSTEM_TEMPLATES.map((template) => {
    let score = 0;
    const reasons: string[] = [];
    let industryMatched = false;

    if (industry && template.industryIds.includes(industry)) {
      score += 50;
      industryMatched = true;
      reasons.push(`Built for ${industry} workflows`);
    }

    if (input.goal && template.goal === input.goal) {
      score += 35;
      reasons.push(`Matches your "${input.goal}" customer goal`);
    }

    if (
      input.pricingModel &&
      template.pricingModels.includes(input.pricingModel)
    ) {
      score += 15;
      reasons.push(`Supports ${input.pricingModel.replace('_', ' ')} pricing`);
    }

    if (input.hasRateCard && template.goal !== 'recommend') {
      reasons.push('Ready to populate from your uploaded rate card');
    }

    if (reasons.length === 0) {
      reasons.push(`General-purpose ${template.goal} starter`);
    }

    return {
      templateId: template.id,
      version: template.version,
      title: template.title,
      goal: template.goal,
      score,
      matched: industryMatched || (Boolean(input.goal) && template.goal === input.goal),
      reasons,
    };
  });

  scored.sort((a, b) => b.score - a.score || a.templateId.localeCompare(b.templateId));
  return scored;
}
