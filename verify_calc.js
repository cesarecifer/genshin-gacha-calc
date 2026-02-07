// 验证当前计算的100%把握抽数

// 角色池出金概率
function p5AtPullChar(n) {
  if (n >= 90) return 1.0;
  if (n <= 73) return 0.006;
  return 0.006 + (n - 73) * 0.06;
}

// 计算从0垫开始的出金分布
function buildPullDist() {
  const dist = new Array(91).fill(0);
  let survive = 1.0;
  for (let n = 1; n < 90; n++) {
    const p = p5AtPullChar(n);
    dist[n] = survive * p;
    survive *= (1 - p);
  }
  dist[90] = survive;
  return dist;
}

// 计算期望
function calcExpectation(dist) {
  let exp = 0;
  for (let i = 0; i < dist.length; i++) {
    exp += i * dist[i];
  }
  return exp;
}

// 计算CDF
function calcCDF(dist) {
  const cdf = new Array(dist.length).fill(0);
  let cum = 0;
  for (let i = 0; i < dist.length; i++) {
    cum += dist[i];
    cdf[i] = cum;
  }
  return cdf;
}

// 找分位数
function findQuantile(cdf, alpha) {
  for (let i = 0; i < cdf.length; i++) {
    if (cdf[i] >= alpha) return i;
  }
  return cdf.length - 1;
}

const dist = buildPullDist();
const cdf = calcCDF(dist);
const expectation = calcExpectation(dist);

console.log("=== 角色池出金分布（从0垫开始）===");
console.log(`期望抽数: ${expectation.toFixed(2)}`);
console.log(`中位数(50%): ${findQuantile(cdf, 0.5)} 抽`);
console.log(`90% 分位: ${findQuantile(cdf, 0.9)} 抽`);
console.log(`99% 分位: ${findQuantile(cdf, 0.99)} 抽`);
console.log(`99.9% 分位: ${findQuantile(cdf, 0.999)} 抽`);
console.log(`99.99% 分位: ${findQuantile(cdf, 0.9999)} 抽`);

// 验证概率总和
const totalProb = dist.reduce((a, b) => a + b, 0);
console.log(`\n概率总和: ${totalProb.toFixed(6)}`);

// 计算获得1个UP角色的抽数（小保底状态）
console.log("\n=== 获得1个UP角色（小保底状态，无捕获明光）===");
console.log("最坏情况: 90抽歪 + 90抽大保底 = 180抽");
console.log("但软保底机制下，实际99.99%分位应该更低");

// 武器池
function p5AtPullWeapon(n) {
  if (n >= 80) return 1.0;
  if (n <= 62) return 0.007;
  return 0.007 + (n - 62) * 0.07;
}

function buildWeaponPullDist() {
  const dist = new Array(81).fill(0);
  let survive = 1.0;
  for (let n = 1; n < 80; n++) {
    const p = p5AtPullWeapon(n);
    dist[n] = survive * p;
    survive *= (1 - p);
  }
  dist[80] = survive;
  return dist;
}

const wDist = buildWeaponPullDist();
const wCDF = calcCDF(wDist);
const wExp = calcExpectation(wDist);

console.log("\n=== 武器池出金分布（从0垫开始）===");
console.log(`期望抽数: ${wExp.toFixed(2)}`);
console.log(`中位数(50%): ${findQuantile(wCDF, 0.5)} 抽`);
console.log(`90% 分位: ${findQuantile(wCDF, 0.9)} 抽`);
console.log(`99% 分位: ${findQuantile(wCDF, 0.99)} 抽`);
console.log(`99.99% 分位: ${findQuantile(wCDF, 0.9999)} 抽`);
