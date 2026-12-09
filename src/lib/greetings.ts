/**
 * 祝福语库：写信页「常用祝福」的 12 条，分圣诞 / 新年 / 友情 / 家人四组，
 * 点一下写进正文。The editor's built-in three (ContextPanel) stay untouched;
 * this is the library the greeting panel in the editor draws from.
 */
export interface GreetingGroup {
  id: string;
  label: string;
  items: string[];
}

export const GREETING_GROUPS: GreetingGroup[] = [
  {
    id: "christmas",
    label: "圣诞",
    items: [
      "圣诞快乐，愿你被温柔以待。",
      "愿这个冬天的风雪之外，总有一盏暖灯为你而亮。",
      "Merry Christmas! Thank you for making this year so bright.",
    ],
  },
  {
    id: "new-year",
    label: "新年",
    items: [
      "新年快乐，愿所有美好如期而至。",
      "平安喜乐，万事胜意，愿星光照亮你所有的温柔梦境。",
      "新的一年，愿你平安顺遂，所愿皆成真。",
    ],
  },
  {
    id: "friendship",
    label: "友情",
    items: [
      "雪落无声，友谊有声，谢谢你一直在。",
      "愿我们的友谊像冬日的壁炉，越冷越暖。",
      "想你的时候，冬天好像也没那么冷了。",
    ],
  },
  {
    id: "family",
    label: "家人",
    items: [
      "天冷了，记得添衣，家里永远有热饭等你。",
      "愿你岁岁平安，家人安康，灯火可亲。",
      "无论走多远，家都是最暖的归处。",
    ],
  },
];

/** All twelve, flattened, in display order. */
export const ALL_GREETINGS: string[] = GREETING_GROUPS.flatMap((g) => g.items);
