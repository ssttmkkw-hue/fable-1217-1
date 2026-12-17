/* 雾港夜铺 —— 数据定义（商品、热食、升级、熟客、每晚配置） */
'use strict';

const PAL = {
  k: '#1b1b2a', w: '#f4f1e8', r: '#d9534f', o: '#e8913a', y: '#f2c94c', g: '#6abf69',
  b: '#4a90d9', n: '#8a5a3c', p: '#d58ac8', c: '#8fdcdc', s: '#aab2c0', d: '#5b6170',
  t: '#e9c9a0', m: '#6b3a2e'
};

// 8x8 像素图标（字符画），用代码生成，不使用任何外部素材
const ICON_ART = {
  chips: ['.oooooo.', '.oyyyyo.', '.oyrryo.', '.oyrryo.', '.oyyyyo.', '.oyyyyo.', '.oooooo.', '..oooo..'],
  cookie: ['..nnnn..', '.ntttnn.', 'ntkttktn', 'ntttkttn', 'ntkttttn', 'nttttktn', '.nttttn.', '..nnnn..'],
  choco: ['........', '.mmmmmm.', '.mnmnmn.', '.mmmmmm.', '.mnmnmn.', '.wwwmmm.', '.wwwmmm.', '........'],
  water: ['...bb...', '...ww...', '..cccc..', '..cwcc..', '..bbbb..', '..cwcc..', '..cccc..', '..cccc..'],
  soda: ['..ssss..', '..rrrr..', '..rwwr..', '..rwrr..', '..rrwr..', '..rwwr..', '..rrrr..', '..ssss..'],
  milk: ['...ww...', '..wwww..', '..wwww..', '..bbbb..', '..wbbw..', '..wwww..', '..wwww..', '..wwww..'],
  tissue: ['........', '...ww...', '..www...', '.pppppp.', '.pwwwwp.', '.pppppp.', '.pppppp.', '........'],
  battery: ['...yy...', '..kkkk..', '..kkkk..', '..oooo..', '..oooo..', '..oooo..', '..oooo..', '..oooo..'],
  raincoat: ['..yyyy..', '.yyyyyy.', 'yyyyyyyy', 'y.yyyy.y', '..yyyy..', '..yyyy..', '..yyyy..', '..yyyy..'],
  bento: ['........', 'kkkkkkkk', 'kwwwkggk', 'kwrwkook', 'kwwwkyyk', 'kkkkkkkk', '........', '........'],
  onigiri: ['...ww...', '..wwww..', '..wwww..', '.wwwwww.', '.wkkkkw.', 'wwkkkkww', 'wwkkkkww', '........'],
  popsicle: ['..cccc..', '..cwcc..', '..cccc..', '..cccc..', '..cccc..', '...tt...', '...tt...', '...tt...'],
  icecream: ['..pppp..', '.pwpppp.', '.pppppp.', '.tttttt.', '..tntn..', '..tttt..', '...tn...', '...tt...'],
  magazine: ['.bbbbbb.', '.bwwwwb.', '.byyyyb.', '.byryyb.', '.byyyyb.', '.bwwwwb.', '.bbbbbb.', '........'],
  postcard: ['........', '.wwwwww.', '.wccccw.', '.wcycgw.', '.wggggw.', '.wwwwww.', '........', '........'],
  squid: ['.rrrrrr.', '.rttttr.', '.rtnntr.', '.rtnntr.', '.rttttr.', '.rrrrrr.', '.rrrrrr.', '..rrrr..'],
  ginger: ['...nn...', '...oo...', '..oooo..', '..oyyo..', '..oyyo..', '..oooo..', '..oooo..', '..oooo..'],
  coffee: ['..s.s...', '...s.s..', '.wwwwww.', '.wnnnnww', '.wwwwwww', '.wwwwww.', '..wwww..', '.dddddd.'],
  oden: ['..t.w.n.', '..t.w.n.', '..t.w.n.', '.rrrrrr.', '.rwwwwr.', '.rrrrrr.', '..rrrr..', '..rrrr..'],
  fried: ['........', '..oooo..', '.onooyo.', 'onooonoo', 'ooonoooo', '.ooonoo.', '..oooo..', '........'],
  hotbento: ['.s..s...', '..s..s..', 'kkkkkkkk', 'kwwwkggk', 'kwrwkook', 'kwwwkyyk', 'kkkkkkkk', '........'],
  box: ['........', '.nnnnnn.', 'nttttttn', 'ntnkkntn', 'nttttttn', 'nttttttn', 'nnnnnnnn', '........']
};

// 货架（俯视店面中的位置，逻辑坐标 320x200）
const SHELVES = {
  snack: { name: '零食架', short: '零食', x: 66, y: 62, products: ['chips', 'cookie', 'choco', 'squid'], colors: ['#e8913a', '#f2c94c', '#8a5a3c', '#d9534f'] },
  drink: { name: '饮料架', short: '饮料', x: 128, y: 62, products: ['water', 'soda', 'milk', 'ginger'], colors: ['#8fdcdc', '#d9534f', '#f4f1e8', '#4a90d9'] },
  daily: { name: '日用架', short: '日用', x: 66, y: 106, products: ['tissue', 'battery', 'raincoat'], colors: ['#d58ac8', '#f2c94c', '#aab2c0', '#6abf69'] },
  bento: { name: '便当柜', short: '便当柜', x: 128, y: 106, products: ['bento', 'onigiri'], colors: ['#f4f1e8', '#6abf69', '#e8913a', '#1b1b2a'], fridge: true },
  ice: { name: '冰柜', short: '冰柜', x: 66, y: 150, products: ['popsicle', 'icecream'], colors: ['#8fdcdc', '#d58ac8', '#f4f1e8', '#e9c9a0'], need: 1, fridge: true },
  mag: { name: '杂志架', short: '杂志', x: 128, y: 150, products: ['magazine', 'postcard'], colors: ['#4a90d9', '#f2c94c', '#d9534f', '#f4f1e8'], need: 2 }
};

const PRODUCTS = {
  chips: { name: '薯片', price: 6 }, cookie: { name: '饼干', price: 5 }, choco: { name: '巧克力', price: 8 },
  squid: { name: '鱿鱼丝', price: 12, need: 3 },
  water: { name: '矿泉水', price: 3 }, soda: { name: '汽水', price: 5 }, milk: { name: '牛奶', price: 7 },
  ginger: { name: '姜茶', price: 9, need: 3 },
  tissue: { name: '纸巾', price: 4 }, battery: { name: '电池', price: 12 }, raincoat: { name: '雨衣', price: 15 },
  bento: { name: '冷便当', price: 14 }, onigiri: { name: '饭团', price: 6 },
  popsicle: { name: '冰棍', price: 4 }, icecream: { name: '冰淇淋', price: 9 },
  magazine: { name: '杂志', price: 14 }, postcard: { name: '明信片', price: 5 }
};
for (const k in PRODUCTS) PRODUCTS[k].cost = Math.round(PRODUCTS[k].price * 0.5);

// 现做热食（机器在右墙）
const HOTS = {
  coffee: { name: '现磨咖啡', short: '咖啡机', price: 10, cost: 3, dur: 5, y: 56, night: 1 },
  oden: { name: '关东煮', short: '关东煮', price: 9, cost: 4, dur: 3.6, y: 92, night: 2 },
  fried: { name: '炸鱼排', short: '炸锅', price: 11, cost: 5, dur: 6.5, y: 128, night: 3 },
  hotbento: { name: '热便当', short: '微波炉', price: 18, cost: 7, dur: 5.5, y: 164, night: 4 }
};
const HOT_X = 294;

// 手账升级
const UPGRADES = [
  { id: 'coffee', name: '咖啡机', costs: [120, 260], desc: ['出杯更快（5 秒 → 3.5 秒）', '出杯飞快（3.5 秒 → 2.4 秒）'] },
  { id: 'shelf', name: '货架容量', costs: [100, 220, 400], desc: ['每个货架 8 → 10 件', '每个货架 10 → 12 件', '每个货架 12 → 15 件'] },
  { id: 'goods', name: '新商品', costs: [150, 320, 500], desc: ['添置冰柜：冰棍、冰淇淋', '添置杂志架：杂志、明信片', '进精品货：鱿鱼丝、姜茶'] },
  { id: 'changer', name: '找零机', costs: [180, 450], desc: ['收银时多一个「一键找零」按钮', '现金也全自动找零，像刷卡一样一步完成'] },
  { id: 'decor', name: '店面装饰', costs: [80, 200, 350], desc: ['窗边挂一串暖色灯串（客人耐心 +5%）', '橱窗装霓虹招牌（耐心再 +5%）', '摆上绿植（耐心再 +5%）'] },
  { id: 'kitchen', name: '厨房设备', costs: [160, 340], desc: ['关东煮 / 炸锅 / 微波炉快 25%', '关东煮 / 炸锅 / 微波炉快 45%'] },
  { id: 'tray', name: '暂放区', costs: [90, 200], desc: ['暂放区 4 → 6 格', '暂放区 6 → 8 格'] },
  { id: 'shoes', name: '防滑跑鞋', costs: [110, 260], desc: ['自己走路更快', '自己走路飞快'] },
  { id: 'awning', name: '门口雨棚', costs: [140], desc: ['门口积水慢一半'] }
];

const STAFF = {
  stock: { name: '阿澈', role: '补货', wage: 60, night: 3, desc: '货架快空时自动去库存间搬货补上。' },
  cook: { name: '禾苗', role: '热食', wage: 80, night: 5, desc: '看着排队客人的订单自动做热食，放进暂放区。' }
};

// 熟客（原创角色）
const REGULARS = {
  zhou: {
    name: '老周', job: '夜班出租车司机', when: n => n % 2 === 1, at: 0.14,
    look: { skin: '#e0b48c', hair: '#555b66', shirt: '#3f6b8c', pants: '#2c2f3d', hat: '#2c2f3d' },
    goods: ['choco'], hots: ['coffee'],
    lines: ['新来的？这家店夜里总算有人了。来杯咖啡，要烫的。',
      '今晚码头那边雾大，拉了三趟都是空车回来。',
      '我闺女在外地念书，爱吃这儿的巧克力，我每回都多买一块寄过去。',
      '跑了二十年夜车，就这家店的灯从来没灭过。',
      '闺女下个月回来，到时候带她来认认你。',
      '她回来啦！说你冲的咖啡比城里的还香。喏，小费拿着。'],
    idle: '老样子。夜里有你这盏灯，踏实。'
  },
  lan: {
    name: '阿岚', job: '赶稿的插画师', when: n => n % 3 === 2, at: 0.42,
    look: { skin: '#f2d2b0', hair: '#7a3f5c', shirt: '#c9a23f', pants: '#3b3550' },
    goods: ['cookie', 'milk'], hots: ['coffee'],
    lines: ['……随便看看。截稿前只有你们这儿还开着。',
      '我画了一晚上灯塔，怎么画都不像。',
      '原来是我一直没画雨。有雨的灯塔才对。',
      '稿子过了！编辑说想看更多这个港口的故事。',
      '能把你这家店画进去吗？就画收银台后面那盏灯。',
      '样书出来了，第十二页就是你。别笑，画得挺像的。'],
    idle: '今晚也画到天亮。咖啡续命。'
  },
  gen: {
    name: '根叔', job: '赶早班船的渔民', when: n => n % 2 === 0, at: 0.8,
    look: { skin: '#c9966b', hair: '#d8d8d8', shirt: '#b5552f', pants: '#3d4a3a', hat: '#e8c14a' },
    goods: ['water'], hots: ['oden', 'fried'],
    lines: ['后生，关东煮多给点汤。出海前得暖暖身子。',
      '今天潮好，回来给你带两条小黄鱼。',
      '鱼带来了，搁你门口桶里了，记得拿。',
      '我那条船比你岁数都大，照样跑得动。',
      '儿子让我别出海了，可不出海我夜里睡不着。',
      '昨天带儿子上了一回船，他说总算懂我了。嘿。'],
    idle: '走了，赶潮水。回头见。'
  },
  man: {
    name: '小满', job: '下夜班的护士', when: n => n >= 4 && n % 3 === 1, at: 0.6,
    look: { skin: '#f0cfae', hair: '#2e2a33', shirt: '#9fd0c8', pants: '#e8e8ee' },
    goods: ['soda'], hots: ['hotbento'],
    lines: ['一份热便当，谢谢……今天站了十个小时。',
      '急诊来了个摔跤的小孩，哭着哭着自己笑了。',
      '你这儿微波炉「叮」的一声，是我一天里最喜欢的声音。',
      '今天终于准点下班——虽然准点也是凌晨。',
      '科里评了个小奖，奖品是一把伞，正好用得上。',
      '下个月调白班了。不过夜宵我还是会来这儿买。'],
    idle: '热便当，老规矩。辛苦啦。'
  },
  ting: {
    name: '阿汀', job: '渡轮售票员', when: n => n >= 2 && (n % 4 === 2 || n % 4 === 3), at: 0.3,
    look: { skin: '#e6c09a', hair: '#30405e', shirt: '#2f4f7a', pants: '#22283a', hat: '#f4f1e8' },
    goods: ['tissue', 'onigiri'], hots: ['oden'],
    lines: ['末班船又晚点了，候船室的贩卖机还坏着，只能来你这儿。',
      '你知道吗，凌晨的码头能听见三种雾笛。',
      '有个乘客把伞落在船上了，我先替她收着。',
      '那把伞的主人找来了，是个画画的姑娘。',
      '明年要开新航线，夜班船更多，你这儿要更忙咯。',
      '给你留了一张首航的船票，哪天歇业了去对岸看看。'],
    idle: '下一班船还有四十分钟，够吃个饭团。'
  }
};

// 每晚的特殊情况
const MODS = {
  rain: { name: '小雨夜', desc: '淅淅沥沥的雨，普通的一晚。', weather: 'rain' },
  heavy: { name: '大雨夜', desc: '雨很大，门口更容易积水。', weather: 'heavy', puddleMul: 1.5 },
  fog: { name: '大雾夜', desc: '雾笛响了一夜。客人一阵一阵地来。', weather: 'fog', clump: true },
  ferry: { name: '末班渡轮晚点', desc: '午夜前后会有一大波下船的客人。', weather: 'rain', peakMul: 1.6 },
  storm: { name: '台风夜', desc: '风雨交加：积水翻倍，客人更急。', weather: 'storm', puddleMul: 2, rushAdd: 0.2, custMul: 0.9 },
  fest: { name: '渔获节前夜', desc: '镇上热闹，客人多两成半，小费翻倍。', weather: 'rain', custMul: 1.25, tipMul: 2 },
  cash: { name: '刷卡机故障', desc: '今晚刷卡机坏了，所有客人都付现金。', weather: 'heavy', cashOnly: true }
};
const FIXED_MODS = [null, 'rain', 'rain', 'heavy', 'rain', 'rain', 'fog', 'ferry', 'heavy', 'storm', 'fest'];
const CYCLE_MODS = ['cash', 'fog', 'ferry', 'storm', 'heavy', 'fest', 'rain'];

const NIGHT_TIPS = {
  1: ['点<b>货架</b>：乱了就整理，缺货就补（会先去库存间搬货）。', '客人排到<b>收银台</b>后，点收银台或排队头像：逐个点商品扫码 → 收款/找零。', '有人点<b>咖啡</b>时：点咖啡机现做，做好再点一下取到「暂放区」。闲的时候可以先做两杯备着。'],
  2: ['新增<b>关东煮</b>：点锅盛一份，放进暂放区。', '下雨天<b>门口会积水</b>，出现水洼就点门口拖干，不然客人踩到会不高兴。'],
  3: ['新增<b>炸锅</b>：炸鱼排要久一点，提前下锅。', '可以在手账里雇<b>阿澈</b>帮忙补货了（按晚付工钱）。'],
  4: ['新增<b>微波炉</b>：热便当会从便当柜里拿一份冷便当。', '半夜会有<b>便当过期</b>（便当柜冒紫色叹号），要点一下撤掉，卖出去会被投诉。'],
  5: ['可以雇<b>禾苗</b>帮忙做热食了。', '开始出现<b>着急的客人</b>（头上红色叹号），点排队头像可以让他先结账。'],
  6: ['大雾夜客人会扎堆进店，闲的时候多备点热食。'],
  8: ['今晚便当会过期两次，订单也更大了。']
};

const LOOKS = {
  skin: ['#f2d2b0', '#e6c09a', '#d1a17a', '#b98560'],
  hair: ['#2e2a33', '#5a3b2a', '#8a5a3c', '#c9a23f', '#555b66', '#7a3f5c', '#d8d8d8'],
  shirt: ['#d9534f', '#4a90d9', '#6abf69', '#e8913a', '#d58ac8', '#8fdcdc', '#f2c94c', '#9a7bd1', '#f4f1e8', '#5b6170'],
  pants: ['#2c2f3d', '#3b3550', '#4a5a78', '#5b4636']
};
