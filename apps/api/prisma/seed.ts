import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client/index';
import {
  CONCERNS,
  GROUP_TIME_OF_DAY,
  INGREDIENTS,
  RULES,
  TEMPLATES,
} from './seed-data';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  // 성분 그룹 + 성분
  const groupIdByName = new Map<string, string>();
  for (const [groupName, ingredientNames] of Object.entries(INGREDIENTS)) {
    const timeOfDay = {
      preferredTimeOfDay: GROUP_TIME_OF_DAY[groupName]?.time ?? null,
      timeOfDayReason: GROUP_TIME_OF_DAY[groupName]?.reason ?? null,
    };
    const group = await prisma.ingredientGroup.upsert({
      where: { name: groupName },
      update: timeOfDay,
      create: { name: groupName, ...timeOfDay },
    });
    groupIdByName.set(groupName, group.id);

    for (const name of ingredientNames) {
      await prisma.ingredient.upsert({
        where: { name },
        update: { groupId: group.id },
        create: { name, groupId: group.id },
      });
    }
  }

  // 병용 규칙
  for (const rule of RULES) {
    const groupAId = groupIdByName.get(rule.a)!;
    const groupBId = groupIdByName.get(rule.b)!;
    await prisma.ingredientRule.upsert({
      where: { groupAId_groupBId: { groupAId, groupBId } },
      update: {
        severity: rule.severity,
        evidenceLevel: rule.evidenceLevel,
        description: rule.description,
      },
      create: {
        groupAId,
        groupBId,
        severity: rule.severity,
        evidenceLevel: rule.evidenceLevel,
        description: rule.description,
      },
    });
  }

  // 고민 매핑
  for (const c of CONCERNS) {
    const groupId = groupIdByName.get(c.group)!;
    await prisma.ingredientGroupConcern.upsert({
      where: { groupId_concernTag: { groupId, concernTag: c.tag } },
      update: {
        effect: c.effect,
        evidenceLevel: c.evidenceLevel,
        weight: c.weight,
        description: c.description,
      },
      create: {
        groupId,
        concernTag: c.tag,
        effect: c.effect,
        evidenceLevel: c.evidenceLevel,
        weight: c.weight,
        description: c.description,
      },
    });
  }

  // 루틴 템플릿
  for (const t of TEMPLATES) {
    const existing = await prisma.routineTemplate.findFirst({
      where: { stepCount: t.stepCount },
    });
    if (existing) {
      // 이미 시드된 DB도 추천 피부타입이 바뀌도록 갱신한다
      await prisma.routineTemplate.update({
        where: { id: existing.id },
        data: { recommendedSkinTypes: t.recommendedSkinTypes as never },
      });
      // 이미 시드된 DB도 label이 채워지도록 순서·카테고리가 모두 맞는 단계만 갱신한다
      for (const [i, step] of t.steps.entries()) {
        await prisma.routineTemplateStep.updateMany({
          where: {
            templateId: existing.id,
            order: i + 1,
            category: step.category as never,
          },
          data: { label: step.label ?? null },
        });
      }
      continue;
    }

    await prisma.routineTemplate.create({
      data: {
        stepCount: t.stepCount,
        recommendedSkinTypes: t.recommendedSkinTypes as never,
        steps: {
          create: t.steps.map((step, i) => ({
            order: i + 1,
            category: step.category as never,
            label: step.label ?? null,
          })),
        },
      },
    });
  }

  console.log('시드 데이터 생성 완료');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
