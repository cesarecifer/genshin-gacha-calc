// ===================== 抽卡概率：单次出金 =====================

// 角色池：本轮保底内，第 n 抽（1~90）的 5★ 概率
function p5AtPullChar(n) {
  if (n <= 0) throw new Error("pull index must be >= 1");
  if (n >= 90) return 1.0;
  if (n <= 73) return 0.006;
  return 0.006 + (n - 73) * 0.06;
}

// 武器池：本轮保底内，第 n 抽（1~80）的 5★ 概率
function p5AtPullWeapon(n) {
  if (n <= 0) throw new Error("pull index must be >= 1");
  if (n >= 80) return 1.0;
  if (n <= 62) return 0.007;
  return 0.007 + (n - 62) * 0.07;
}

// 从 0 垫开始，到下一金需要 d 抽的分布
function buildStdWaitDist(p5Func, maxPull) {
  const dist = new Array(maxPull + 1).fill(0);
  let survive = 1.0;
  for (let n = 1; n < maxPull; n++) {
    const p = p5Func(n);
    dist[n] = survive * p;
    survive *= (1 - p);
  }
  dist[maxPull] = survive;
  return dist;
}

// 从当前 pity 开始，到下一金需要 d 抽的分布
function buildWaitFromPity(pity, p5Func, maxPull) {
  if (pity < 0 || pity >= maxPull) {
    throw new Error(`pity must be in [0, ${maxPull - 1}]`);
  }
  const remaining = maxPull - pity;
  const dist = new Array(remaining + 1).fill(0);
  let survive = 1.0;
  for (let d = 1; d < remaining; d++) {
    const n = pity + d;
    const p = p5Func(n);
    dist[d] = survive * p;
    survive *= (1 - p);
  }
  dist[remaining] = survive;
  return dist;
}

// ===================== 通用工具：卷积 & 组合数 =====================

function convolve(a, b) {
  const res = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    const ai = a[i];
    if (!ai) continue;
    for (let j = 0; j < b.length; j++) {
      const bj = b[j];
      if (!bj) continue;
      res[i + j] += ai * bj;
    }
  }
  return res;
}

function binom(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = (res * (n - k + i)) / i;
  }
  return res;
}

// ===================== 角色池 M 分布（含捕获明光精确计算） =====================
// 捕获明光：计数器 0-3，每歪一次+1，到3时下次小保底必不歪且重置为1
// 状态：(已获得UP数, 是否大保底, 捕获明光计数)

function buildMDistributionChar(targetCopies, isGuaranteed, radianceCount) {
  const T = targetCopies;
  if (T <= 0) return [1.0]; // 不需要抽

  // DP: 状态 = (got, guaranteed, radiance)
  // got: 已获得UP角色数 (0..T)
  // guaranteed: 是否大保底 (0 or 1)
  // radiance: 捕获明光计数 (0..3)
  
  const maxM = T * 2; // 最多需要 2*T 个5★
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
        // 已完成，保持状态
        newDp[k] = (newDp[k] || 0) + prob;
        continue;
      }
      
      if (guar === 1) {
        // 大保底：必出UP
        const newGot = got + 1;
        const newGuar = 0;
        // 大保底出UP不影响捕获明光计数（计数器保持）
        const newRad = rad;
        if (newGot === T) {
          PM[m] += prob;
        } else {
          const nk = key(newGot, newGuar, newRad);
          newDp[nk] = (newDp[nk] || 0) + prob;
        }
      } else {
        // 小保底
        if (rad >= 3) {
          // 捕获明光触发：必出UP，计数器归1
          const newGot = got + 1;
          const newGuar = 0;
          const newRad = 1;
          if (newGot === T) {
            PM[m] += prob;
          } else {
            const nk = key(newGot, newGuar, newRad);
            newDp[nk] = (newDp[nk] || 0) + prob;
          }
        } else {
          // 正常小保底：50% UP，50% 歪
          // 50% 出UP
          {
            const newGot = got + 1;
            const newGuar = 0;
            // 小保底不歪：计数器-1（最小0）
            const newRad = Math.max(0, rad - 1);
            if (newGot === T) {
              PM[m] += prob * 0.5;
            } else {
              const nk = key(newGot, newGuar, newRad);
              newDp[nk] = (newDp[nk] || 0) + prob * 0.5;
            }
          }
          // 50% 歪
          {
            const newGuar = 1; // 下次大保底
            // 小保底歪：计数器+1
            const newRad = rad + 1;
            const nk = key(got, newGuar, newRad);
            newDp[nk] = (newDp[nk] || 0) + prob * 0.5;
          }
        }
      }
    }
    
    dp = newDp;
  }
  
  return PM;
}

// ===================== 武器池 M 分布（定轨值1 + UP保底） =====================
// 规则：
// - 75% 出两把UP之一（各37.5%），25% 出常驻
// - UP保底：上次出常驻，下次必出两把UP之一（各50%）
// - 定轨机制：命定值0或1，满1时下次5★必出定轨武器
// 状态：(已获得定轨武器数, 命定值, 是否UP保底)

function buildMDistributionWeapon(targetCopies, fatePoints, isUpGuaranteed) {
  const T = targetCopies;
  if (T <= 0) return [1.0]; // 不需要抽

  // 概率
  const pTarget = 0.375;    // 定轨武器概率
  const pOtherUP = 0.375;   // 另一把UP概率
  const pStandard = 0.25;   // 常驻概率
  
  // 最多需要 2*T 个5★（每次都歪一次）
  const maxM = T * 2;
  const PM = new Array(maxM + 1).fill(0);
  
  // DP: dp[got][fate][upGuar] = 概率
  let dp = {};
  const key = (got, fate, upGuar) => `${got},${fate},${upGuar}`;
  dp[key(0, fatePoints, isUpGuaranteed ? 1 : 0)] = 1.0;
  
  for (let m = 1; m <= maxM; m++) {
    const newDp = {};
    
    for (const k in dp) {
      const prob = dp[k];
      if (!prob) continue;
      const [gotStr, fateStr, upGuarStr] = k.split(',');
      const got = parseInt(gotStr);
      const fate = parseInt(fateStr);
      const upGuar = parseInt(upGuarStr);
      
      if (got >= T) {
        newDp[k] = (newDp[k] || 0) + prob;
        continue;
      }
      
      if (fate === 1) {
        // 命定值满：必出定轨武器
        const newGot = got + 1;
        const newFate = 0;
        const newUpGuar = 0;
        if (newGot === T) {
          PM[m] += prob;
        } else {
          const nk = key(newGot, newFate, newUpGuar);
          newDp[nk] = (newDp[nk] || 0) + prob;
        }
      } else if (upGuar === 1) {
        // UP保底：必出两把UP之一（各50%）
        // 50% 出定轨
        {
          const newGot = got + 1;
          const newFate = 0;
          const newUpGuar = 0;
          if (newGot === T) {
            PM[m] += prob * 0.5;
          } else {
            const nk = key(newGot, newFate, newUpGuar);
            newDp[nk] = (newDp[nk] || 0) + prob * 0.5;
          }
        }
        // 50% 出另一把UP（命定值+1）
        {
          const newFate = 1;
          const newUpGuar = 0;
          const nk = key(got, newFate, newUpGuar);
          newDp[nk] = (newDp[nk] || 0) + prob * 0.5;
        }
      } else {
        // 正常情况：37.5% 定轨，37.5% 另一把UP，25% 常驻
        // 37.5% 出定轨
        {
          const newGot = got + 1;
          const newFate = 0;
          const newUpGuar = 0;
          if (newGot === T) {
            PM[m] += prob * pTarget;
          } else {
            const nk = key(newGot, newFate, newUpGuar);
            newDp[nk] = (newDp[nk] || 0) + prob * pTarget;
          }
        }
        // 37.5% 出另一把UP（命定值+1）
        {
          const newFate = 1;
          const newUpGuar = 0;
          const nk = key(got, newFate, newUpGuar);
          newDp[nk] = (newDp[nk] || 0) + prob * pOtherUP;
        }
        // 25% 出常驻（命定值+1，触发UP保底）
        {
          const newFate = 1;
          const newUpGuar = 1;
          const nk = key(got, newFate, newUpGuar);
          newDp[nk] = (newDp[nk] || 0) + prob * pStandard;
        }
      }
    }
    
    dp = newDp;
  }
  
  return PM;
}

// ===================== S 分布：总抽数 =====================

function buildSDistribution(pity, PM, stdWaitDist, waitFromPity) {
  const F_std = stdWaitDist;
  const F0 = waitFromPity;
  
  const maxM = PM.length - 1;
  if (maxM <= 0) return { dist: [1.0], cdf: [1.0] };
  
  const maxK = Math.max(0, maxM - 1);

  const sumStd = [];
  sumStd[0] = [1.0];
  for (let k = 1; k <= maxK; k++) {
    sumStd[k] = convolve(sumStd[k - 1], F_std);
  }

  let PS = [];

  for (let m = 1; m <= maxM; m++) {
    const pM = PM[m];
    if (!pM) continue;

    let distGivenM;
    if (m === 1) {
      distGivenM = F0;
    } else {
      const sumDist = sumStd[m - 1];
      distGivenM = convolve(F0, sumDist);
    }

    if (PS.length < distGivenM.length) {
      const oldLen = PS.length;
      PS.length = distGivenM.length;
      for (let i = oldLen; i < PS.length; i++) PS[i] = 0;
    }

    for (let n = 0; n < distGivenM.length; n++) {
      const v = distGivenM[n];
      if (!v) continue;
      PS[n] += v * pM;
    }
  }

  if (PS.length === 0) {
    return { dist: [1.0], cdf: [1.0] };
  }

  const CDF = new Array(PS.length).fill(0);
  let cum = 0;
  for (let n = 0; n < PS.length; n++) {
    cum += PS[n] || 0;
    CDF[n] = cum;
  }

  const last = CDF[CDF.length - 1];
  if (last > 0) {
    const factor = 1 / last;
    for (let n = 0; n < PS.length; n++) {
      PS[n] *= factor;
      CDF[n] *= factor;
    }
  }

  return { dist: PS, cdf: CDF };
}

function findUpperQuantile(cdf, alpha) {
  for (let n = 0; n < cdf.length; n++) {
    if (cdf[n] >= alpha) return n;
  }
  return cdf.length - 1;
}

// ===================== 单池计算 =====================

// 计算理论最坏情况抽数
function calcCharWorstCase(targetCopies, isGuaranteed, pity) {
  const maxPull = 90;
  // 每个UP角色最坏需要 2 个5★（小保底歪 + 大保底）
  // 但如果已经大保底，最坏只需 1 个5★
  let worstCaseM = 0;
  let currentGuaranteed = isGuaranteed;
  
  for (let i = 0; i < targetCopies; i++) {
    if (currentGuaranteed) {
      worstCaseM += 1; // 大保底只需1个5★
      currentGuaranteed = false;
    } else {
      worstCaseM += 2; // 小保底最坏：歪 + 大保底
      // 出UP后还是小保底状态
    }
  }
  
  // 每个5★最坏情况：从当前垫抽开始，最多还需要 (90 - pity) 抽
  // 然后每次出金后重置，最坏又是90抽
  const remainingFirst = maxPull - pity;
  if (worstCaseM === 0) return 0;
  if (worstCaseM === 1) return remainingFirst;
  return remainingFirst + (worstCaseM - 1) * maxPull;
}

function computeCharacterPullsDist(params) {
  const { pity, isGuaranteed, radianceCount, targetCopies } = params;
  
  if (targetCopies <= 0) {
    return { dist: [1.0], cdf: [1.0], pulls90: 0, pulls95: 0, pulls999: 0, pulls100: 0 };
  }

  const maxPull = 90;
  const stdWait = buildStdWaitDist(p5AtPullChar, maxPull);
  const waitFromPity = buildWaitFromPity(pity, p5AtPullChar, maxPull);
  const PM = buildMDistributionChar(targetCopies, isGuaranteed, radianceCount);
  
  const { dist, cdf } = buildSDistribution(pity, PM, stdWait, waitFromPity);

  const pulls90 = findUpperQuantile(cdf, 0.9);
  const pulls95 = findUpperQuantile(cdf, 0.95);
  const pulls999 = findUpperQuantile(cdf, 0.999);
  
  // 100%把握 = 理论最坏情况（所有软保底都不触发，纯吃硬保底）
  const pulls100 = calcCharWorstCase(targetCopies, isGuaranteed, pity);

  return { dist, cdf, pulls90, pulls95, pulls999, pulls100 };
}

// 计算武器池理论最坏情况
function calcWeaponWorstCase(targetCopies, fatePoints, isUpGuaranteed, pity) {
  const maxPull = 80;
  // 武器池最坏情况：每次出金都吃满定轨
  // 定轨值满1时必出定轨，所以最多需要 2 个5★ 获得1把定轨武器
  // 但如果当前命定值=1且是UP保底，可能情况不同
  
  let worstCaseM = 0;
  let currentFate = fatePoints;
  let currentUpGuar = isUpGuaranteed;
  
  for (let i = 0; i < targetCopies; i++) {
    if (currentFate === 1) {
      // 命定值满，下次必出定轨
      worstCaseM += 1;
      currentFate = 0;
      currentUpGuar = false;
    } else {
      // 最坏：出另一把UP（命定值+1），然后下次必出定轨
      // 或者出常驻（命定值+1），然后UP保底出UP之一，再出定轨
      // 最坏需要 2 个5★
      worstCaseM += 2;
      currentFate = 0;
      currentUpGuar = false;
    }
  }
  
  const remainingFirst = maxPull - pity;
  if (worstCaseM === 0) return 0;
  if (worstCaseM === 1) return remainingFirst;
  return remainingFirst + (worstCaseM - 1) * maxPull;
}

function computeWeaponPullsDist(params) {
  const { pity, fatePoints, isUpGuaranteed, targetCopies } = params;
  
  if (targetCopies <= 0) {
    return { dist: [1.0], cdf: [1.0], pulls90: 0, pulls95: 0, pulls999: 0, pulls100: 0 };
  }

  const maxPull = 80;
  const stdWait = buildStdWaitDist(p5AtPullWeapon, maxPull);
  const waitFromPity = buildWaitFromPity(pity, p5AtPullWeapon, maxPull);
  const PM = buildMDistributionWeapon(targetCopies, fatePoints, isUpGuaranteed);
  
  const { dist, cdf } = buildSDistribution(pity, PM, stdWait, waitFromPity);

  const pulls90 = findUpperQuantile(cdf, 0.9);
  const pulls95 = findUpperQuantile(cdf, 0.95);
  const pulls999 = findUpperQuantile(cdf, 0.999);
  
  // 100%把握 = 理论最坏情况
  const pulls100 = calcWeaponWorstCase(targetCopies, fatePoints, isUpGuaranteed, pity);

  return { dist, cdf, pulls90, pulls95, pulls999, pulls100 };
}

// ===================== 策略计算工具函数 =====================

// 安全获取 CDF 值
function cdfAt(cdf, n) {
  if (n < 0) return 0;
  if (n >= cdf.length) return 1;
  return cdf[n];
}

// 计算 P(S_A + S_B <= B)：两者都完成的概率
function probBoth(distA, cdfB, B) {
  let p = 0;
  const maxX = Math.min(B, distA.length - 1);
  for (let x = 0; x <= maxX; x++) {
    const px = distA[x];
    if (!px) continue;
    p += px * cdfAt(cdfB, B - x);
  }
  return p;
}

// 计算严格策略 A→B 的各项概率
function strategyStats(distFirst, cdfFirst, distSecond, cdfSecond, B) {
  // 至少拿到第一个目标的概率
  const pFirst = cdfAt(cdfFirst, B);
  // 两者都拿到的概率（顺序无关）
  const pBoth = probBoth(distFirst, cdfSecond, B);
  // 只拿到第一个（第二个没拿到）
  const pOnlyFirst = Math.max(0, pFirst - pBoth);
  // 只拿到第二个（在严格策略下不可能，因为不完成第一个就不会抽第二个）
  const pOnlySecond = 0;
  // 两个都没拿到
  const pNone = Math.max(0, 1 - pFirst);

  return { pFirst, pBoth, pOnlyFirst, pOnlySecond, pNone };
}

// ===================== 各档位概率分布计算 =====================

// 计算角色池获得 0, 1, 2, ..., maxTarget 个UP角色各自所需抽数的 S 分布
function buildCharSDistributions(maxTarget, pity, isGuaranteed, radianceCount) {
  const maxPull = 90;
  const stdWait = buildStdWaitDist(p5AtPullChar, maxPull);
  const waitFromPity = buildWaitFromPity(pity, p5AtPullChar, maxPull);
  
  const results = [];
  for (let t = 0; t <= maxTarget; t++) {
    if (t === 0) {
      results.push({ dist: [1.0], cdf: [1.0] });
    } else {
      const PM = buildMDistributionChar(t, isGuaranteed, radianceCount);
      const { dist, cdf } = buildSDistribution(pity, PM, stdWait, waitFromPity);
      results.push({ dist, cdf });
    }
  }
  return results;
}

// 计算武器池获得 0, 1, 2, ..., maxTarget 把定轨武器各自所需抽数的 S 分布
function buildWeaponSDistributions(maxTarget, pity, fatePoints, isUpGuaranteed) {
  const maxPull = 80;
  const stdWait = buildStdWaitDist(p5AtPullWeapon, maxPull);
  const waitFromPity = buildWaitFromPity(pity, p5AtPullWeapon, maxPull);
  
  const results = [];
  for (let t = 0; t <= maxTarget; t++) {
    if (t === 0) {
      results.push({ dist: [1.0], cdf: [1.0] });
    } else {
      const PM = buildMDistributionWeapon(t, fatePoints, isUpGuaranteed);
      const { dist, cdf } = buildSDistribution(pity, PM, stdWait, waitFromPity);
      results.push({ dist, cdf });
    }
  }
  return results;
}

// 计算严格策略下各档位的概率分布
// 返回: { firstDist: [p0, p1, ...], secondDist: [p0, p1, ...] }
// firstDist[k] = 拿到恰好 k 个第一目标的概率
// secondDist[j] = 拿到恰好 j 个第二目标的概率
function calcTierDistribution(firstSDistributions, secondSDistributions, B) {
  const maxFirst = firstSDistributions.length - 1;
  const maxSecond = secondSDistributions.length - 1;
  
  // 计算拿到恰好 k 个第一目标的概率
  // P(恰好k个) = P(S_k <= B) - P(S_{k+1} <= B)
  const firstDist = new Array(maxFirst + 1).fill(0);
  for (let k = 0; k <= maxFirst; k++) {
    const pAtLeastK = cdfAt(firstSDistributions[k].cdf, B);
    const pAtLeastKPlus1 = k < maxFirst ? cdfAt(firstSDistributions[k + 1].cdf, B) : 0;
    firstDist[k] = Math.max(0, pAtLeastK - pAtLeastKPlus1);
  }
  
  // 计算拿到恰好 j 个第二目标的概率
  // 需要对所有可能的第一目标数量 k 求和
  // P(恰好j个第二) = Σ_k P(恰好k个第一) * P(恰好j个第二 | 用了S_k抽在第一目标)
  const secondDist = new Array(maxSecond + 1).fill(0);
  
  for (let k = 0; k <= maxFirst; k++) {
    const pK = firstDist[k];
    if (pK < 1e-12) continue;
    
    const firstSDist = firstSDistributions[k].dist;
    
    // 对于每个可能的第一目标消耗抽数 x
    for (let x = 0; x < firstSDist.length; x++) {
      const pX = firstSDist[x];
      if (pX < 1e-12) continue;
      
      const remaining = B - x;
      if (remaining < 0) continue;
      
      // 剩余资源能拿到恰好 j 个第二目标的概率
      for (let j = 0; j <= maxSecond; j++) {
        const pAtLeastJ = cdfAt(secondSDistributions[j].cdf, remaining);
        const pAtLeastJPlus1 = j < maxSecond ? cdfAt(secondSDistributions[j + 1].cdf, remaining) : 0;
        const pExactlyJ = Math.max(0, pAtLeastJ - pAtLeastJPlus1);
        
        secondDist[j] += pK * (pX / cdfAt(firstSDistributions[k].cdf, B)) * pExactlyJ;
      }
    }
  }
  
  // 归一化（处理浮点误差）
  const sumFirst = firstDist.reduce((a, b) => a + b, 0);
  if (sumFirst > 0) {
    for (let i = 0; i < firstDist.length; i++) firstDist[i] /= sumFirst;
  }
  
  const sumSecond = secondDist.reduce((a, b) => a + b, 0);
  if (sumSecond > 0) {
    for (let i = 0; i < secondDist.length; i++) secondDist[i] /= sumSecond;
  }
  
  return { firstDist, secondDist };
}

// ===================== 联合计算 =====================

function computeCombinedStats(params) {
  const {
    gems, savedPulls,
    charPity, charGuaranteed, charRadiance, charTarget,
    weaponPity, weaponFate, weaponUpGuaranteed, weaponTarget
  } = params;

  const pullsFromGems = Math.floor(gems / 160);
  const totalPulls = pullsFromGems + savedPulls;

  // 计算各池分布
  const charResult = computeCharacterPullsDist({
    pity: charPity,
    isGuaranteed: charGuaranteed,
    radianceCount: charRadiance,
    targetCopies: charTarget
  });

  const weaponResult = computeWeaponPullsDist({
    pity: weaponPity,
    fatePoints: weaponFate,
    isUpGuaranteed: weaponUpGuaranteed,
    targetCopies: weaponTarget
  });

  // 联合分布：卷积两个分布（顺序不影响总抽数分布）
  let combinedDist;
  if (charTarget <= 0 && weaponTarget <= 0) {
    combinedDist = [1.0];
  } else if (charTarget <= 0) {
    combinedDist = weaponResult.dist;
  } else if (weaponTarget <= 0) {
    combinedDist = charResult.dist;
  } else {
    combinedDist = convolve(charResult.dist, weaponResult.dist);
  }

  // 计算联合CDF
  const combinedCDF = new Array(combinedDist.length).fill(0);
  let cum = 0;
  for (let n = 0; n < combinedDist.length; n++) {
    cum += combinedDist[n] || 0;
    combinedCDF[n] = cum;
  }

  // 归一化
  const last = combinedCDF[combinedCDF.length - 1];
  if (last > 0) {
    const factor = 1 / last;
    for (let n = 0; n < combinedDist.length; n++) {
      combinedDist[n] *= factor;
      combinedCDF[n] *= factor;
    }
  }

  const totalPulls90 = findUpperQuantile(combinedCDF, 0.9);
  const totalPulls95 = findUpperQuantile(combinedCDF, 0.95);
  const totalPulls999 = findUpperQuantile(combinedCDF, 0.999);
  
  // 100%把握 = 理论最坏情况（各池最坏情况之和）
  const totalPulls100 = charResult.pulls100 + weaponResult.pulls100;

  // ===================== 策略对比计算 =====================
  // 只有当两个目标都 > 0 时才有策略对比的意义
  let strategyCharFirst = null;
  let strategyWeaponFirst = null;
  let tierDistCharFirst = null;
  let tierDistWeaponFirst = null;
  
  if (charTarget > 0 && weaponTarget > 0) {
    // 先角色后武器
    strategyCharFirst = strategyStats(
      charResult.dist, charResult.cdf,
      weaponResult.dist, weaponResult.cdf,
      totalPulls
    );
    
    // 先武器后角色
    strategyWeaponFirst = strategyStats(
      weaponResult.dist, weaponResult.cdf,
      charResult.dist, charResult.cdf,
      totalPulls
    );
    
    // 各档位概率分布
    const charSDistributions = buildCharSDistributions(charTarget, charPity, charGuaranteed, charRadiance);
    const weaponSDistributions = buildWeaponSDistributions(weaponTarget, weaponPity, weaponFate, weaponUpGuaranteed);
    
    // 先角色后武器的各档位分布
    tierDistCharFirst = calcTierDistribution(charSDistributions, weaponSDistributions, totalPulls);
    
    // 先武器后角色的各档位分布
    tierDistWeaponFirst = calcTierDistribution(weaponSDistributions, charSDistributions, totalPulls);
  }

  // 当前资源的成功概率（两者都完成）
  let pSuccess = 0;
  if (totalPulls >= 0) {
    if (totalPulls >= combinedCDF.length) {
      pSuccess = 1.0;
    } else {
      pSuccess = combinedCDF[totalPulls];
    }
  }

  return {
    totalPulls,
    pSuccess,
    totalPulls90,
    totalPulls95,
    totalPulls999,
    totalPulls100,
    charResult,
    weaponResult,
    charTarget,
    weaponTarget,
    combinedDist,
    combinedCDF,
    // 策略对比
    strategyCharFirst,
    strategyWeaponFirst,
    // 各档位概率分布
    tierDistCharFirst,
    tierDistWeaponFirst
  };
}

// ===================== 网页交互 =====================

function formatPercent(x) {
  return (x * 100).toFixed(2) + "%";
}

function formatShortage(totalPulls, needed) {
  const diff = needed - totalPulls;
  if (diff <= 0) {
    return `<span class="enough">已足够 ✓</span>`;
  }
  const gemsNeeded = diff * 160;
  return `<span class="shortage">还差 ${diff} 抽（${gemsNeeded.toLocaleString()} 原石）</span>`;
}

function onCalculate() {
  const gems = parseInt(document.getElementById("gems").value || "0", 10);
  const savedPulls = parseInt(document.getElementById("savedPulls").value || "0", 10);

  // 角色池参数
  const charPity = parseInt(document.getElementById("charPity").value || "0", 10);
  const charGuaranteed = document.getElementById("charGuaranteed").checked;
  const charRadiance = parseInt(document.getElementById("charRadiance").value || "0", 10);
  const charTarget = parseInt(document.getElementById("charTarget").value || "0", 10);

  // 武器池参数
  const weaponPity = parseInt(document.getElementById("weaponPity").value || "0", 10);
  const weaponFate = parseInt(document.getElementById("weaponFate").value || "0", 10);
  const weaponUpGuaranteed = document.getElementById("weaponUpGuaranteed").checked;
  const weaponTarget = parseInt(document.getElementById("weaponTarget").value || "0", 10);

  const errorEl = document.getElementById("error");
  const resultEl = document.getElementById("result");
  errorEl.textContent = "";
  resultEl.innerHTML = "";

  try {
    // 验证输入
    if (charPity < 0 || charPity > 89) {
      throw new Error("角色池已垫抽数必须在 0~89 之间");
    }
    if (charRadiance < 0 || charRadiance > 3) {
      throw new Error("捕获明光计数必须在 0~3 之间");
    }
    if (charTarget < 0) {
      throw new Error("目标角色数量不能为负");
    }
    if (weaponPity < 0 || weaponPity > 79) {
      throw new Error("武器池已垫抽数必须在 0~79 之间");
    }
    if (weaponFate < 0 || weaponFate > 1) {
      throw new Error("命定值必须在 0~1 之间");
    }
    if (weaponTarget < 0) {
      throw new Error("目标武器数量不能为负");
    }
    if (charTarget === 0 && weaponTarget === 0) {
      throw new Error("请至少设置一个目标（角色或武器）");
    }

    const stats = computeCombinedStats({
      gems,
      savedPulls,
      charPity,
      charGuaranteed,
      charRadiance,
      charTarget,
      weaponPity,
      weaponFate,
      weaponUpGuaranteed,
      weaponTarget
    });

    let html = `
      <div class="result-section">
        <h3>📊 总体结果</h3>
        <div class="result-row">本次最多可抽：<b>${stats.totalPulls}</b> 抽</div>
        <div class="result-row">当前资源成功概率：<b>${formatPercent(stats.pSuccess)}</b></div>
        <hr>
        <div class="result-row">
          <span>90% 把握需要：<b>${stats.totalPulls90}</b> 抽</span>
          <span>${formatShortage(stats.totalPulls, stats.totalPulls90)}</span>
        </div>
        <div class="result-row">
          <span>95% 把握需要：<b>${stats.totalPulls95}</b> 抽</span>
          <span>${formatShortage(stats.totalPulls, stats.totalPulls95)}</span>
        </div>
        <div class="result-row">
          <span>99.9% 把握需要：<b>${stats.totalPulls999}</b> 抽</span>
          <span>${formatShortage(stats.totalPulls, stats.totalPulls999)}</span>
        </div>
        <div class="result-row" style="opacity:0.7;font-size:0.9em;">
          <span>💯 理论最坏：${stats.totalPulls100} 抽（所有软保底失效）</span>
          <span>${formatShortage(stats.totalPulls, stats.totalPulls100)}</span>
        </div>
      </div>
    `;

    // 角色池详情
    if (charTarget > 0) {
      html += `
        <div class="result-section char-section">
          <h3>👤 角色池（${charTarget} 个UP角色）</h3>
          <div class="result-row">
            <span>90%：<b>${stats.charResult.pulls90}</b> 抽</span>
            <span>95%：<b>${stats.charResult.pulls95}</b> 抽</span>
            <span>99.9%：<b>${stats.charResult.pulls999}</b> 抽</span>
          </div>
          <div class="result-row" style="opacity:0.7;font-size:0.85em;">
            <span>💯 理论最坏：${stats.charResult.pulls100} 抽</span>
          </div>
        </div>
      `;
    }

    // 武器池详情
    if (weaponTarget > 0) {
      html += `
        <div class="result-section weapon-section">
          <h3>🗡️ 武器池（${weaponTarget} 把定轨武器）</h3>
          <div class="result-row">
            <span>90%：<b>${stats.weaponResult.pulls90}</b> 抽</span>
            <span>95%：<b>${stats.weaponResult.pulls95}</b> 抽</span>
            <span>99.9%：<b>${stats.weaponResult.pulls999}</b> 抽</span>
          </div>
          <div class="result-row" style="opacity:0.7;font-size:0.85em;">
            <span>💯 理论最坏：${stats.weaponResult.pulls100} 抽</span>
          </div>
        </div>
      `;
    }

    // 策略对比（只有当两个目标都 > 0 时才显示）
    if (stats.strategyCharFirst && stats.strategyWeaponFirst) {
      const cf = stats.strategyCharFirst;
      const wf = stats.strategyWeaponFirst;
      const tcf = stats.tierDistCharFirst;
      const twf = stats.tierDistWeaponFirst;
      
      // 生成各档位分布的 HTML
      function renderTierDist(tierDist, firstLabel, secondLabel, firstMax, secondMax) {
        let html = '';
        const firstUnit = firstLabel === '武器' ? '把' : '个';
        const secondUnit = secondLabel === '武器' ? '把' : '个';
        
        // 第一目标分布
        html += `<div style="margin-top:8px;"><b>${firstLabel}分布：</b></div>`;
        html += '<div class="tier-dist">';
        for (let i = 0; i <= firstMax; i++) {
          const p = tierDist.firstDist[i] || 0;
          if (p >= 0.0001) {
            html += `<span class="tier-item">${i}${firstUnit}: <b>${formatPercent(p)}</b></span>`;
          }
        }
        html += '</div>';
        
        // 第二目标分布
        html += `<div style="margin-top:8px;"><b>${secondLabel}分布：</b></div>`;
        html += '<div class="tier-dist">';
        for (let j = 0; j <= secondMax; j++) {
          const p = tierDist.secondDist[j] || 0;
          if (p >= 0.0001) {
            html += `<span class="tier-item">${j}${secondUnit}: <b>${formatPercent(p)}</b></span>`;
          }
        }
        html += '</div>';
        
        return html;
      }
      
      html += `
        <div class="result-section strategy-section">
          <h3>🎯 策略对比（资源不足时的保底策略）</h3>
          <p style="opacity:0.7;font-size:0.85em;margin-bottom:12px;">
            顺序不影响"全都拿到"的概率，但会影响资源不足时优先保住哪个目标。
          </p>
          
          <div class="strategy-compare">
            <div class="strategy-card">
              <h4>👤 先抽角色</h4>
              <div class="strategy-row">
                <span>至少拿到角色：</span>
                <b>${formatPercent(cf.pFirst)}</b>
              </div>
              <div class="strategy-row">
                <span>两者都拿到：</span>
                <b>${formatPercent(cf.pBoth)}</b>
              </div>
              <div class="strategy-row">
                <span>只拿到角色：</span>
                <b>${formatPercent(cf.pOnlyFirst)}</b>
              </div>
              <div class="strategy-row" style="opacity:0.6;">
                <span>都没拿到：</span>
                <b>${formatPercent(cf.pNone)}</b>
              </div>
              ${tcf ? renderTierDist(tcf, '角色', '武器', stats.charTarget, stats.weaponTarget) : ''}
            </div>
            
            <div class="strategy-card">
              <h4>🗡️ 先抽武器</h4>
              <div class="strategy-row">
                <span>至少拿到武器：</span>
                <b>${formatPercent(wf.pFirst)}</b>
              </div>
              <div class="strategy-row">
                <span>两者都拿到：</span>
                <b>${formatPercent(wf.pBoth)}</b>
              </div>
              <div class="strategy-row">
                <span>只拿到武器：</span>
                <b>${formatPercent(wf.pOnlyFirst)}</b>
              </div>
              <div class="strategy-row" style="opacity:0.6;">
                <span>都没拿到：</span>
                <b>${formatPercent(wf.pNone)}</b>
              </div>
              ${twf ? renderTierDist(twf, '武器', '角色', stats.weaponTarget, stats.charTarget) : ''}
            </div>
          </div>
        </div>
      `;
    }

    resultEl.innerHTML = html;
  } catch (e) {
    errorEl.textContent = e.message || String(e);
  }
}

window.addEventListener("DOMContentLoaded", function () {
  const calcBtn = document.getElementById("calcBtn");
  if (calcBtn) {
    calcBtn.addEventListener("click", onCalculate);
  }
});
