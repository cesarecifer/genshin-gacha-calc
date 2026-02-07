// 验证捕获明光机制下的小保底综合概率

function simulateRadiance(trials = 1000000) {
  let smallPityCount = 0;
  let upCount = 0;
  
  for (let t = 0; t < trials; t++) {
    let c = 0; // 捕获明光计数器
    let guaranteed = false; // 是否大保底
    
    // 模拟多次抽卡，收集小保底数据
    for (let pull = 0; pull < 1000; pull++) {
      if (!guaranteed) {
        // 小保底
        smallPityCount++;
        
        let isUP;
        if (c >= 3) {
          // 触发捕获明光
          isUP = true;
          c = 1; // 触发后归1（官方说明）
        } else {
          // 正常50/50
          isUP = Math.random() < 0.5;
          if (isUP) {
            c = Math.max(0, c - 1);
          } else {
            c = c + 1;
          }
        }
        
        if (isUP) {
          upCount++;
          guaranteed = false; // 出UP后还是小保底
        } else {
          guaranteed = true; // 歪了变大保底
        }
      } else {
        // 大保底必出UP
        guaranteed = false;
      }
    }
  }
  
  return upCount / smallPityCount;
}

const prob = simulateRadiance();
console.log(`小保底出UP的综合概率: ${(prob * 100).toFixed(3)}%`);
console.log(`官方数据: 55.000%`);
console.log(`差异: ${((prob - 0.55) * 100).toFixed(3)}%`);
