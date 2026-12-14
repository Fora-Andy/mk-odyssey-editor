import { describe } from 'vitest';
import { defineExhaustiveScenario } from './enemy-attack-exhaustive-helpers';

describe('左侧攻击全组合：258 组 × 三种召唤场景', () => {
  defineExhaustiveScenario(1);
});
