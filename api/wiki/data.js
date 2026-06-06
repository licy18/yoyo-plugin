const wikiApi = 'https://wiki.biligame.com/ap/api.php'
const wikiUserAgent = 'Mozilla/5.0 yoyo-plugin BWiki template sync'

const elementData = [
  elementRecord(1, '火', 'huo', '#d25556', 'fire'),
  elementRecord(2, '风', 'feng', '#d2915d', 'wind'),
  elementRecord(3, '地', 'di', '#bfa454', 'earth'),
  elementRecord(4, '木', 'mu', '#74bc74', 'wood'),
  elementRecord(5, '冰', 'bing', '#69c0bd', 'ice'),
  elementRecord(6, '水', 'shui', '#46a9d5', 'water'),
  elementRecord(7, '雷', 'lei', '#6f75d4', 'thunder'),
  elementRecord(8, '光', 'guang', '#d6b267', 'light'),
  elementRecord(9, '暗', 'an', '#7D5BBC', 'dark'),
  elementRecord(0, '无', 'wu', '#7da9bc', 'wu')
]

const professionData = [
  professionRecord(1, '爆发', '02', '具备<color=#DD8D4B>爆发输出</color>的能力，能通过稳定消耗失序造成更高的伤害。'),
  professionRecord(2, '破坏', '03', '擅长<color=#DD8D4B>破坏架势</color>，能通过稳定消耗失序<color=#DD8D4B>大量削减对手架势槽</color>。'),
  professionRecord(3, '猛攻', '01', '具备<color=#DD8D4B>稳定输出</color>的能力，能在<color=#DD8D4B>造成高伤害</color>的同时为敌人叠加失序。'),
  professionRecord(4, '增幅', '04', '具备<color=#DD8D4B>高效叠加调谐失序</color>的能力，为队友制造更好的输出环境。'),
  professionRecord(5, '赋予', '05', '具备多样的<color=#DD8D4B>辅助能力</color>，能为同伴<color=#DD8D4B>提供各种增益</color>，提升队伍的战斗能力。')
]

const groupData = [
  groupRecord(1, '辰王朝', '01'),
  groupRecord(2, '罗吉亚帝国', '02'),
  groupRecord(3, '罗吉尼亚联邦', '03'),
  groupRecord(5, '祈云', '04'),
  groupRecord(7, '洛斯兰瑟', '06'),
  groupRecord(9, '阿瓦利安', '07'),
  groupRecord(10, '夏露露村', '08'),
  groupRecord(11, '断风磐', '09'),
  groupRecord(12, '弗利斯城邦', '10'),
  groupRecord(99, '无阵营', '16')
]

const templateSyncConfig = {
  Hero: {
    categories: ['分类:角色'],
    templateName: '角色图鉴',
    parser: heroFromTemplateParams
  },
  Kibo: {
    categories: ['分类:奇波'],
    templateName: '奇波图鉴',
    parser: kiboFromTemplateParams
  },
  Accessory: {
    categories: ['分类:装备'],
    templateName: '装备图鉴',
    parser: accessoryFromTemplateParams
  }
}

const baseDataByPath = {
  '模块:Icon/element': elementData,
  '模块:Icon/groups': groupData,
  '模块:Icon/profession': professionData
}

const professionByName = new Map(professionData.map((item) => [item.name, item]))
const groupByName = new Map(groupData.map((item) => [item.name, item]))
const elementByName = new Map(elementData.flatMap((item) => [
  [item.abbrName, item],
  [item.name, item],
  [`${item.abbrName}属性`, item]
]))

function elementRecord(id, name, wikiIconName, color, petName) {
  return {
    id,
    name,
    abbrName: name,
    elementColor: color,
    icon: [
      `tex_battle_icon_${wikiIconName}.png`,
      `tex_battle_icon_${wikiIconName}_white.png`,
      `tex_battle_icon_${wikiIconName}4.png`,
      `tex_icon_petelem_${petName}.png`
    ],
    petElem: `tex_icon_petelem_${petName}.png`,
    skillElem: `tex_battle_icon_${wikiIconName}.png`,
    kiboCardIcon: `tex_battle_icon_${wikiIconName}.png`
  }
}

function professionRecord(id, name, iconId, desc = '') {
  return {
    id,
    name,
    icon: [
      `tex_common_icon_profession_s_${iconId}.png`,
      `tex_common_icon_profession_${iconId}.png`,
      `tex_common_icon_profession_l_${iconId}.png`,
      `tex_common_icon_profession_sele_${iconId}.png`
    ],
    desc
  }
}

function groupRecord(id, name, iconId) {
  return {
    id,
    name,
    icon: [
      `tex_icon_group_small_${iconId}.png`,
      `tex_icon_group_normal_${iconId}.png`,
      `tex_icon_group_large_${iconId}.png`
    ]
  }
}

function cloneData(value) {
  return JSON.parse(JSON.stringify(value))
}

async function getWikiBaseData() {
  return {
    element: cloneData(elementData),
    groups: cloneData(groupData),
    profession: cloneData(professionData)
  }
}

async function getWikiTemplateData(kind, { fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch_unavailable')
  const config = templateSyncConfig[kind]
  if (!config) throw new Error(`unknown_wiki_template_kind_${kind}`)

  const titles = []
  for (const category of config.categories) {
    titles.push(...await getWikiCategoryMembers(category, fetchImpl))
  }
  const uniqueTitles = [...new Set(titles)]
  const pageContents = await getWikiPageContents(uniqueTitles, fetchImpl)
  const output = []

  for (const title of uniqueTitles) {
    const content = pageContents.get(title)
    if (!content) continue
    const params = parseWikiTemplateParams(content, config.templateName)
    const entity = config.parser(params, '', title)
    if (entity?.id && entity?.name) output.push(entity)
  }

  return output.sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id), 'zh-Hans-CN'))
}

async function getWikiCategoryMembers(categoryTitle, fetchImpl = globalThis.fetch) {
  const titles = []
  let cmcontinue = ''
  do {
    const url = new URL(wikiApi)
    url.searchParams.set('action', 'query')
    url.searchParams.set('format', 'json')
    url.searchParams.set('list', 'categorymembers')
    url.searchParams.set('cmtitle', categoryTitle)
    url.searchParams.set('cmnamespace', '0')
    url.searchParams.set('cmlimit', '500')
    if (cmcontinue) url.searchParams.set('cmcontinue', cmcontinue)
    const response = await fetchImpl(url, { headers: wikiHeaders() })
    if (!response.ok) throw new Error(`wiki_category_http_${response.status}`)
    const body = await response.json()
    for (const item of body?.query?.categorymembers || []) {
      if (item?.title) titles.push(String(item.title))
    }
    cmcontinue = body?.continue?.cmcontinue || ''
  } while (cmcontinue)
  return [...new Set(titles)]
}

async function getWikiPageContents(titles, fetchImpl = globalThis.fetch) {
  const output = new Map()
  const uniqueTitles = [...new Set((Array.isArray(titles) ? titles : [titles])
    .map((title) => String(title || '').trim())
    .filter(Boolean))]
  const batchSize = 40
  for (let index = 0; index < uniqueTitles.length; index += batchSize) {
    const batch = uniqueTitles.slice(index, index + batchSize)
    const url = new URL(wikiApi)
    url.searchParams.set('action', 'query')
    url.searchParams.set('prop', 'revisions')
    url.searchParams.set('rvprop', 'content')
    url.searchParams.set('format', 'json')
    url.searchParams.set('titles', batch.join('|'))
    const response = await fetchImpl(url, { headers: wikiHeaders() })
    if (!response.ok) throw new Error(`wiki_http_${response.status}`)
    const body = await response.json()
    for (const [pageIndex, page] of Object.values(body?.query?.pages || {}).entries()) {
      const content = page?.revisions?.[0]?.['*'] || page?.revisions?.[0]?.slots?.main?.['*'] || ''
      const pageTitle = page?.title || batch[pageIndex]
      if (pageTitle && content) output.set(String(pageTitle), content)
    }
  }
  return output
}

function wikiHeaders() {
  return {
    'user-agent': wikiUserAgent,
    referer: 'https://wiki.biligame.com/ap/'
  }
}

function parseWikiTemplateParams(content, templateName) {
  const lines = String(content || '').split(/\r?\n/)
  const params = {}
  let active = false
  let key = ''
  let valueLines = []
  const commit = () => {
    if (!key) return
    params[key] = valueLines.join('\n').replace(/\n?\}\}\s*$/u, '').trim()
    key = ''
    valueLines = []
  }

  for (const line of lines) {
    const trimmed = line.trim()
    if (!active) {
      if (isTemplateStart(trimmed, templateName)) active = true
      continue
    }
    if (/^\}\}\s*$/u.test(trimmed)) {
      commit()
      break
    }
    const match = line.match(/^\|([^=\n]+)=(.*)$/u)
    if (match) {
      commit()
      key = match[1].trim()
      valueLines = [match[2] ?? '']
    } else if (key) {
      valueLines.push(line)
    }
  }
  commit()
  return params
}

function isTemplateStart(line, templateName) {
  if (!line.startsWith(`{{${templateName}`)) return false
  const next = line.charAt(templateName.length + 2)
  return !next || next === '|' || next === '}' || /\s/u.test(next)
}

function heroFromTemplateParams(params, id, fallbackName = '') {
  const heroId = cleanTemplateText(params.id || id)
  const name = cleanTemplateText(params['名称'] || fallbackName || heroId)
  const position = professionForName(params['职业'])
  const group = groupForName(params['阵营'])
  const element = elementForName(params['元素'])
  return compactObject({
    id: toIdValue(heroId),
    name,
    englishName: cleanTemplateText(params['英文名']),
    rarity: heroRarityForName(params['稀有度']),
    groups: group?.id || undefined,
    group,
    position,
    profession: position,
    element,
    weaponType: cleanTemplateText(params['武器']),
    birthday: cleanTemplateText(params['生日']),
    race: cleanTemplateText(params['种族']),
    desc: cleanTemplateText(params['描述']),
    intro: cleanTemplateText(params['介绍']),
    description: cleanTemplateText(params['描述']),
    avatarTexture: heroAvatarTextures(heroId),
    charData: compactObject({
      characterGroup: group,
      characterVoice: collectTemplateVoices(params)
    }),
    skillSystem: collectTemplateSkills(params, heroId),
    talent: collectTemplateTalents(params),
    source: 'bwiki-template'
  })
}

function kiboFromTemplateParams(params, id, fallbackName = '') {
  const entityId = cleanTemplateText(params.id || id)
  const name = cleanTemplateText(params['名称'] || fallbackName || entityId)
  const element = elementForName(params['元素'])
  const tagName = cleanTemplateText(params['标签'])
  const size = parseSize(params['身高'])
  const traits = collectTraitSkills(params)
  return compactObject({
    id: toIdValue(entityId),
    name,
    iconographyNum: toIdValue(entityId),
    element: element ? [element] : [],
    egg: toIdValue(entityId),
    race: splitTemplateList(params['种族']).map((raceType, index) => ({ ID: index + 1, raceType })),
    petStage: cleanTemplateText(params['阶段']) ? { name: cleanTemplateText(params['阶段']) } : undefined,
    battleTag: tagName ? kiboBattleTag(tagName) : undefined,
    size,
    desc: cleanTemplateText(params['描述']),
    description: cleanTemplateText(params['描述']),
    feature: cleanTemplateText(params['特征']),
    labor: splitTemplateList(params['家园工种']),
    drops: splitTemplateList(params['掉落素材']),
    alternateColor: cleanTemplateText(params['异色']),
    version: cleanTemplateText(params['实装版本']),
    petIcon: `tex_icon_pet_${entityId}.png`,
    petBattleIcon: [`tex_icon_pet_battle_${entityId}.png`, `tex_icon_pet_battleskill_${entityId}.png`],
    petPixelIcon: `tex_icon_pet_${entityId}_1.png`,
    kiboBoxCardIcon: [
      `tex_pet_kibo_card_backeffect_${entityId}.png`,
      `tex_pet_kibo_card_foreeffect_${entityId}.png`,
      `tex_pet_kibo_card_background_${entityId}.png`,
      `tex_pet_kibo_card_foreground_${entityId}.png`,
      `tex_pet_kibo_card_kibo_${entityId}.png`
    ],
    kiboCardIcon: `tex_icon_petcard_${entityId}.png`,
    talent: cleanTemplateText(params['体型']) ? { sizeType: { sizeName: cleanTemplateText(params['体型']) } } : undefined,
    rank: compactObject({
      evolutionName: cleanTemplateText(params['进化系列']),
      evolutionAfterStart: cleanTemplateText(params['进化下级'])
    }),
    kiboBPropertyskillList: traits,
    bPropertyskillList: [],
    signatureSkillList: compactArray([petSkillFromTemplatePrefix(params, '固定技能')]),
    skillList: collectPetNumberedSkills(params),
    breakSkillList: compactArray([petSkillFromTemplatePrefix(params, '合击技能')]),
    source: 'bwiki-template'
  })
}

function accessoryFromTemplateParams(params, id, fallbackName = '') {
  const entityId = cleanTemplateText(params.id || id)
  const name = cleanTemplateText(params['名称'] || fallbackName || entityId)
  const image = cleanAssetName(params['图片'])
  const setName = cleanTemplateText(params['套装'])
  return compactObject({
    id: toIdValue(entityId),
    name,
    rarity: accessoryRarityForName(params['稀有度']),
    type: accessoryTypeForName(params['类型']),
    typeName: cleanTemplateText(params['类型']),
    setId: setName ? { id: setName, name: setName } : undefined,
    texture: accessoryTextures(image),
    icon: image,
    mainAttr: collectEquipmentAttrs(params, '主属性'),
    subParameter: collectEquipmentAttrs(params, '副属性'),
    desc: cleanTemplateText(params['描述']),
    description: cleanTemplateText(params['描述']),
    sourceWay: cleanTemplateText(params['获取方式']),
    obtain: cleanTemplateText(params['获取方式']),
    version: cleanTemplateText(params['实装版本']),
    source: 'bwiki-template'
  })
}

function collectTemplateSkills(params, heroId) {
  const skills = []
  for (let index = 1; index <= 12; index += 1) {
    const name = cleanTemplateText(params[`技能${index}名`])
    const description = cleanTemplateText(params[`技能${index}描述`] || params[`技能${index}模板`])
    const icon = cleanAssetName(params[`技能${index}图`])
    if (!isUsefulTemplateValue(name) && !isUsefulTemplateValue(description) && !icon) continue
    const skillId = Number(`${heroId}${String(index).padStart(2, '0')}`)
    skills.push({
      id: Number.isFinite(skillId) ? skillId : `${heroId}${index}`,
      name: isUsefulTemplateValue(name) ? name : `技能${index}`,
      icon,
      battleSkillIcon: icon,
      skillTypeName: inferSkillType(index, description),
      skillDescribe: description || '',
      skillSpecialDesc: cleanTemplateText(params[`技能${index}星脉密语`]),
      skillLevel: skillLevelFromTemplate(params, index)
    })
  }
  return skills
}

function skillLevelFromTemplate(params, index) {
  const names = splitTemplateList(params[`技能${index}属性名`])
  const values = String(params[`技能${index}属性值`] ?? '')
    .split('/')
    .map((row) => splitTemplateList(row))
    .filter((row) => row.length)
  const golds = splitTemplateList(params[`技能${index}属性消耗`])
  return { name: names, values, golds }
}

function collectTemplateTalents(params) {
  const groups = []
  for (let groupIndex = 1; groupIndex <= 12; groupIndex += 1) {
    const count = Math.max(Number(params[`星赐${groupIndex}数`]) || 0, 5)
    const items = []
    for (let itemIndex = 1; itemIndex <= count; itemIndex += 1) {
      const name = cleanTemplateText(params[`星赐${groupIndex}名${itemIndex}`])
      const desc = cleanTemplateText(params[`星赐${groupIndex}描述${itemIndex}`])
      const icon = cleanAssetName(params[`星赐${groupIndex}图${itemIndex}`])
      if (!isUsefulTemplateValue(name) && !desc && !icon) continue
      items.push({
        id: `${groupIndex}-${itemIndex}`,
        name: isUsefulTemplateValue(name) ? name : `星赐${groupIndex}-${itemIndex}`,
        desc,
        icon,
        typeName: '星赐'
      })
    }
    if (items.length) groups.push(items)
  }
  return groups
}

function collectTemplateVoices(params) {
  const voices = []
  for (const category of ['角色语音', '战斗语音', '探索语音']) {
    const count = Math.max(Number(params[`${category}数`]) || 0, 80)
    for (let index = 1; index <= count; index += 1) {
      const title = cleanTemplateText(params[`${category}${index}名`])
      const text = cleanTemplateText(params[`${category}${index}文本`])
      const file = cleanAssetName(params[`${category}${index}文件`])
      if (!title && !text && !file) continue
      voices.push({ title: title || `${category}${index}`, text, file })
    }
  }
  return voices
}

function collectPetNumberedSkills(params) {
  const skills = []
  for (let index = 1; index <= 12; index += 1) {
    const skill = petSkillFromTemplatePrefix(params, `技能${index}`)
    if (skill) skills.push(skill)
  }
  return skills
}

function petSkillFromTemplatePrefix(params, prefix) {
  const name = cleanTemplateText(params[prefix])
  const icon = cleanAssetName(params[`${prefix}图`])
  const levels = []
  for (let index = 1; index <= 8; index += 1) {
    const description = cleanTemplateText(params[`${prefix}描述${index}`])
    if (description) levels.push({ id: index, skillDescribe: description })
  }
  if (!isUsefulTemplateValue(name) && !icon && !levels.length) return null
  return {
    name: isUsefulTemplateValue(name) ? name : prefix,
    icon,
    battleSkillIcon: battleIconName(icon),
    skillElement: elementForName(params[`${prefix}元素`])?.id || '',
    level: levels.length ? levels : [{ id: 1, skillDescribe: '' }],
    skillLevel: []
  }
}

function collectTraitSkills(params) {
  const traits = []
  for (let index = 1; index <= 8; index += 1) {
    const name = cleanTemplateText(params[`特性${index}`])
    const desc = cleanTemplateText(params[`特性${index}描述`])
    if (!isUsefulTemplateValue(name) && !desc) continue
    traits.push({
      name: isUsefulTemplateValue(name) ? name : `特性${index}`,
      level: [{ id: index, skillDescribe: desc || '' }],
      skillLevel: []
    })
  }
  return traits
}

function collectEquipmentAttrs(params, prefix) {
  const out = []
  for (let index = 1; index <= 8; index += 1) {
    const name = cleanTemplateText(params[`${prefix}${index}`])
    const value = cleanTemplateText(params[`${prefix}${index}值`])
    if (!isUsefulTemplateValue(name) && !value) continue
    out.push({
      id: index,
      name: isUsefulTemplateValue(name) ? name : `${prefix}${index}`,
      value
    })
  }
  return out
}

function splitTemplateList(value) {
  return String(value ?? '')
    .split(/[|,，、·]/u)
    .map((item) => cleanTemplateText(item))
    .filter(isUsefulTemplateValue)
}

function professionForName(value) {
  const name = cleanTemplateText(value)
  return name ? cloneData(professionByName.get(name) || { name }) : undefined
}

function groupForName(value) {
  const name = cleanTemplateText(value)
  return name ? cloneData(groupByName.get(name) || { name }) : undefined
}

function elementForName(value) {
  const raw = cleanTemplateText(value).replace(/属性$/u, '')
  if (!raw) return undefined
  const base = elementByName.get(raw) || elementByName.get(`${raw}属性`) || { name: raw, abbrName: raw }
  return cloneData({
    ...base,
    name: base.name?.endsWith('属性') ? base.name : `${base.abbrName || base.name}属性`,
    abbrName: base.abbrName || raw
  })
}

function heroRarityForName(value) {
  const text = cleanTemplateText(value).toUpperCase()
  const star = Number(text.match(/(\d)\s*星/u)?.[1])
  const byStar = {
    1: { id: 0, name: 'N', equipFilter: '1星' },
    2: { id: 1, name: 'R', equipFilter: '2星' },
    3: { id: 2, name: 'R', equipFilter: '3星' },
    4: { id: 3, name: 'SR', equipFilter: '4星' },
    5: { id: 4, name: 'SSR', equipFilter: '5星' }
  }
  if (byStar[star]) return byStar[star]
  if (text === 'SSR') return byStar[5]
  if (text === 'SR') return byStar[4]
  if (text === 'R') return byStar[3]
  return undefined
}

function accessoryRarityForName(value) {
  const star = Number(cleanTemplateText(value).match(/(\d)\s*星/u)?.[1])
  return Number.isFinite(star) ? Math.max(star - 1, 0) : undefined
}

function accessoryTypeForName(value) {
  const name = cleanTemplateText(value)
  const map = {
    头饰: 1,
    项链: 2,
    戒指: 3,
    耳环: 4,
    耳饰: 4,
    胸针: 5
  }
  return map[name] || 0
}

function kiboBattleTag(title) {
  return {
    title,
    color: '#FFFFFF',
    battle: 'tex_battle_tag_kibo_1.png'
  }
}

function accessoryTextures(image) {
  if (!image) return []
  return [
    image,
    image.replace('_item_', '_ui_'),
    image.replace('_item_', '_large_')
  ]
}

function heroAvatarTextures(id) {
  const value = String(id || '').trim()
  if (!value) return []
  return [
    `tex_icon_hero_l_${value}.png`,
    `tex_icon_hero_m_${value}.png`,
    `tex_icon_hero_s_${value}.png`,
    `tex_icon_hero_get_${value}.png`,
    `tex_icon_hero_full_${value}.png`,
    `tex_icon_hero_get_${value}.png`
  ]
}

function battleIconName(icon) {
  return icon ? icon.replace(/(\.[a-z]+)$/iu, '_battle$1') : ''
}

function inferSkillType(index, description = '') {
  const firstBracket = String(description || '').match(/【([^】]+)】/u)?.[1]
  if (firstBracket) return firstBracket
  return ['普攻', '星鸣技', '星决技', '星携技', '星赐'][index - 1] || ''
}

function parseSize(value) {
  const text = cleanTemplateText(value)
  const number = Number(text.match(/[\d.]+/u)?.[0])
  if (!Number.isFinite(number)) return undefined
  return Math.round(number * 10000)
}

function cleanAssetName(value) {
  const text = cleanTemplateText(value)
  if (!isUsefulTemplateValue(text) || !/\.(png|jpe?g|webp|gif|bmp|svg)$/iu.test(text)) return ''
  return text
    .replace(/^(file:|文件:)/iu, '')
    .trim()
}

function cleanTemplateText(value) {
  return String(value ?? '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<span\b[^>]*style=["'][^"']*color\s*:\s*(#[0-9a-fA-F]{3,8})[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi, '<color=$1>$2</color>')
    .replace(/<font\b[^>]*color=["']?(#[0-9a-fA-F]{3,8})["']?[^>]*>([\s\S]*?)<\/font>/gi, '<color=$1>$2</color>')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<(?!\/?color(?:=|>|\s))[^>]+>/gi, '')
    .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\r?\n\s*/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function isUsefulTemplateValue(value) {
  const text = cleanTemplateText(value)
  return Boolean(text && text !== '0' && text !== '-')
}

function toIdValue(value) {
  const numericId = Number(value)
  return Number.isFinite(numericId) ? numericId : value
}

function compactArray(values) {
  return values.filter(Boolean)
}

function compactObject(object) {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => {
    if (value == null || value === '') return false
    if (Array.isArray(value)) return value.length > 0
    if (typeof value === 'object') return Object.keys(value).length > 0
    return true
  }))
}

const getWikiData = async (path) => {
  if (baseDataByPath[path]) return cloneData(baseDataByPath[path])
  throw new Error(`unsupported_wiki_data_path_${path}`)
}

const getWikiModuleData = async (module, options) => getWikiTemplateData(module, options)

export {
  getWikiBaseData,
  getWikiCategoryMembers,
  getWikiData,
  getWikiModuleData,
  getWikiPageContents,
  getWikiTemplateData,
  parseWikiTemplateParams
}
