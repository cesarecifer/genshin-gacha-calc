// 验证不同初始radiance对1个UP角色期望抽数的影响

function computeCharDist(pity, isGuaranteed, radianceCount) {
  // 简化版：只算角色池M分布
  const T = 1;
  const maxM = 10;
  const PM = new Array(maxM + 1).fill(0);
  
  let dp = {};
  const key = (got, guar, rad) => `${got},${guar},${rad}`;
  dp[key(0, isGuaranteed ? 1 : 0, radianceCount)] = 1.0;
  
  for (let m = 1; m <= maxM; m++) {
    const newDp = {};
    for (const k in dp) {
      const prob = dp[k];
      if (!prob) continue;
      const [gotStr, guarStr, radStr] = k.split(',');
      const got = parseInt(gotStr);
      const guar = parseInt(guarStr);
      const rad = parseInt(radStr);
      
      if (got >= T) {
        newDp[k] = (newDp[k] || 0) + prob;
        continue;
      }
      
      if (guar === 1) {
        const newGot = got + 1;
        if (newGot === T) {
          PM[m] += prob;
        } else {
          const nk = key(newGot, 0, rad);
          newDp[nk] = (newDp[nk] || 0) + prob;
        }
      } else {
        if (rad >= 3) {
          const newGot = got + 1;
          if (newGot === T) {
            PM[m] += prob;
          } else {
            const nk = key(newGot, 0, 1); // 触发后归1
            newDp[nk] = (newDp[nk] || 0) + prob;
          }
        } else {
          // 50% UP
          {
            const newGot = got + 1;
            if (newGot === T) {
              PM[m] += prob * 0.5;
            } else {
              const nk = key(newGot, 0, Math.max(0, rad - 1));
              newDp[nk] = (newDp[nk] || 0) + prob * 0.5;
            }
          }
          // 50% 歪
          {
            const nk = key(got, 1, rad + 1);
            newDp[nk] = (newDp[nk] || 0) + prob * 0.5;
          }
        }
      }
    }
    dp = newDp;
  }
  
  // 计算期望
  let expected = 0;
  for (let m = 1; m <= maxM; m++) {
    expected += m * PM[m];
  }
  return expected;
}

console.log('目标1个UP角色，非大保底起始：');
console.log(`radiance=0: 期望 ${computeCharDist(0, false, 0).toFixed(2)} 个5★`);
console.log(`radiance=1: 期望 ${computeCharDist(0, false, 1).toFixed(2)} 个5★`);
console.log(`radiance=2: 期望 ${computeCharDist(0, false, 2).toFixed(2)} 个5★`);
console.log(`radiance=3: 期望 ${computeCharDist(0, false, 3).toFixed(2)} 个5★`);
