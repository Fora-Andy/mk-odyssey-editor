/**
 * 行动卡 124–137 文案改为「以卡图为准」（2026-12-05）。
 *
 * 背景：导入时 124–137 的效果文字取自作者表 `II级基础行动_最终表_2026-11-16.csv`；
 * 作者确认应以**成品卡图**为准。`card_images.md` 记录了逐字差异（124/129/130/131/135 等），
 * 这里把 14 张卡的基本/强力效果替换为卡图转录（行内换行已合并，编辑器会自己重排）。
 *
 * 只改私用数据 `F:\dsh\MK\odyssey-private\import\actions.json`，不碰仓库内文件。
 * 说明：卡图上的绿色关键词框（如 124 的「吸血」）当前渲染器还不支持富文本，本次只对齐文字。
 *
 * 用法：node scripts/apply-card-image-texts-2026-12-05.mjs
 */
import fs from 'node:fs';

const FILE = 'F:/dsh/MK/odyssey-private/import/actions.json';

/** 成品卡图逐字转录（`card_images.md` §2；换行已合并） */
const CARD_TEXTS = {
  '124': {
    basic: '攻击2，格挡2，或者支付一点红色魔力以获得攻击4。',
    power: '去除伤害分配阶段中加入手牌的第一张创伤卡牌，若此你在攻击阶段中获得吸血攻击2。',
  },
  '125': {
    basic: '攻击2或影响力2',
    power: '攻击5或影响力4。声誉-1。声誉+1。',
  },
  '126': {
    basic: '攻击2。',
    power: '攻击4或格挡5。魔力源近乎枯竭时，改为攻击5或格挡4。',
  },
  '127': {
    basic: '攻击2，格挡2，或者打出另一张红色行动或法术卡牌，免费获得它的强力效果。',
    power: '攻击4，火焰攻击3或寒冰攻击3。',
  },
  '128': {
    basic: '影响力2或一支部队的招募费用-1。',
    power: '影响力7。声誉-2或者受到一点创伤。',
  },
  '129': {
    basic: '攻击2或影响力2',
    power: '攻击6或影响力7。声誉-2。声誉+1。',
  },
  '130': {
    basic: '从手牌中弃掉另一张卡牌，以获得任意基本数值效果3，或者治疗2。',
    power: '从手牌中弃掉另一张卡牌，以获得任意基本数值效果5，或使你下一张打出的功能牌的基础数值效果+4。',
  },
  '131': {
    basic: '将弃牌堆的一张创伤卡牌加入手牌，以获得一颗任意颜色的魔晶，放入物品栏。',
    power: '弃掉另一张卡牌，以获得一颗同色魔晶和一个任意颜色的魔力标记。',
  },
  '132': {
    basic: '格挡2，或者笨重攻击5',
    power: '冰火格挡2。魔力近乎枯竭时，本次格挡获得+1奖励。',
  },
  '133': {
    basic: '攻击2，格挡2，或者支付一点蓝色魔力以获得格挡5。',
    power: '治疗并重整你的1、2（魔力近乎枯竭时）或3（魔力完全枯竭时）级部队。',
  },
  '134': {
    basic: '移动力2，或者打出另一张白色行动或法术卡牌，免费获得它的强力效果。',
    power: '远程攻击3，或者攻城笨重攻击4。',
  },
  '135': {
    basic: '接下来你打出的一张（改为至多两张）远程攻击效果的卡牌，每张获得+1奖励。',
    power: '移动力3。将场上的一个肆虐敌人翻面，直到回合结束。它无法被激怒并且你可以经过它的所在格但无法停留。',
  },
  '136': {
    basic: '远程攻击1，或者将一张弃牌堆中的创伤加入手牌以获得远程攻击2。',
    power: '受到一点创伤。本卡牌视为蓝色。目标敌人不攻击。',
  },
  '137': {
    basic: '移动力2，或者支付一点白色魔力以获得远程攻击3。',
    power: '探索一个距离2以内的板块。获得一个任意颜色的魔力标记或者一颗任意基础色魔晶，将魔晶放入物品栏。',
  },
};

const actions = JSON.parse(fs.readFileSync(FILE, 'utf8'));
let changed = 0;
for (const record of actions) {
  const text = CARD_TEXTS[record.number];
  if (!text) continue;
  if (record.basicText !== text.basic || record.powerText !== text.power) changed += 1;
  record.basicText = text.basic;
  record.powerText = text.power;
  record.notes = `${record.notes ?? ''}`.replace(/；文案以成品卡图为准$/, '') + '；文案以成品卡图为准';
}
fs.writeFileSync(FILE, JSON.stringify(actions, null, 2), 'utf8');
console.log(JSON.stringify({ updated: Object.keys(CARD_TEXTS).length, changed }, null, 2));
