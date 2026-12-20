export interface TorikumiMatch {
  division: '幕内' | '十両';
  boutNo: number;
  eastName: string;
  eastYomi: string;
  eastEnglish: string;
  eastRank: string;
  eastProfileUrl: string;
  westName: string;
  westYomi: string;
  westEnglish: string;
  westRank: string;
  westProfileUrl: string;
  kimarite: string;
  winner?: 'east' | 'west' | null;
  isPlayoff?: true;
}

export interface TorikumiDivisionDay {
  day: number;
  dayName: string;
  dayHead: string;
  division: '幕内' | '十両';
  absentees?: Array<{
    id: number;
    name: string;
    profileUrl: string;
  }>;
  matches: TorikumiMatch[];
}

export interface TorikumiDailyData {
  makuuchi: TorikumiDivisionDay;
  juryo: TorikumiDivisionDay;
}

export interface TorikumiArchiveDay {
  day: number;
  isoDate: string;
  pathDate: string;
  label: string;
  dayHead: string;
  status: 'published' | 'pending';
  statusMessage?: string | null;
  data: TorikumiDailyData;
}

export interface TorikumiDataSet {
  bashoId?: number;
  bashoName: string;
  year: string;
  updatedAt: string;
  resultUpdatedAt: string;
  scheduleUpdatedAt: string;
  today?: TorikumiDailyData | null;
  tomorrow?: TorikumiDailyData | null;
  resultDays?: TorikumiArchiveDay[];
  scheduleDays?: TorikumiArchiveDay[];
}

export const torikumiData: TorikumiDataSet = {
  "bashoId": 639,
  "bashoName": "一月場所",
  "year": "令和九年",
  "updatedAt": "2026-12-21T07:54:35+09:00",
  "resultUpdatedAt": "2026-12-21T07:54:35+09:00",
  "scheduleUpdatedAt": "2026-12-21T07:54:35+09:00",
  "today": null,
  "tomorrow": null,
  "resultDays": [
    {
      "day": 1,
      "isoDate": "2027-01-10",
      "pathDate": "20270110",
      "label": "初日",
      "dayHead": "初日： 2027年1月10日(日)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 1,
          "dayName": "取組日 初日",
          "dayHead": "初日： 2027年1月10日(日)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 1,
          "dayName": "取組日 初日",
          "dayHead": "初日： 2027年1月10日(日)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 2,
      "isoDate": "2027-01-11",
      "pathDate": "20270111",
      "label": "二日目",
      "dayHead": "二日目： 2027年1月11日(月)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 2,
          "dayName": "取組日 二日目",
          "dayHead": "二日目： 2027年1月11日(月)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 2,
          "dayName": "取組日 二日目",
          "dayHead": "二日目： 2027年1月11日(月)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 3,
      "isoDate": "2027-01-12",
      "pathDate": "20270112",
      "label": "三日目",
      "dayHead": "三日目： 2027年1月12日(火)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 3,
          "dayName": "取組日 三日目",
          "dayHead": "三日目： 2027年1月12日(火)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 3,
          "dayName": "取組日 三日目",
          "dayHead": "三日目： 2027年1月12日(火)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 4,
      "isoDate": "2027-01-13",
      "pathDate": "20270113",
      "label": "四日目",
      "dayHead": "四日目： 2027年1月13日(水)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 4,
          "dayName": "取組日 四日目",
          "dayHead": "四日目： 2027年1月13日(水)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 4,
          "dayName": "取組日 四日目",
          "dayHead": "四日目： 2027年1月13日(水)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 5,
      "isoDate": "2027-01-14",
      "pathDate": "20270114",
      "label": "五日目",
      "dayHead": "五日目： 2027年1月14日(木)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 5,
          "dayName": "取組日 五日目",
          "dayHead": "五日目： 2027年1月14日(木)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 5,
          "dayName": "取組日 五日目",
          "dayHead": "五日目： 2027年1月14日(木)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 6,
      "isoDate": "2027-01-15",
      "pathDate": "20270115",
      "label": "六日目",
      "dayHead": "六日目： 2027年1月15日(金)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 6,
          "dayName": "取組日 六日目",
          "dayHead": "六日目： 2027年1月15日(金)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 6,
          "dayName": "取組日 六日目",
          "dayHead": "六日目： 2027年1月15日(金)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 7,
      "isoDate": "2027-01-16",
      "pathDate": "20270116",
      "label": "七日目",
      "dayHead": "七日目： 2027年1月16日(土)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 7,
          "dayName": "取組日 七日目",
          "dayHead": "七日目： 2027年1月16日(土)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 7,
          "dayName": "取組日 七日目",
          "dayHead": "七日目： 2027年1月16日(土)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 8,
      "isoDate": "2027-01-17",
      "pathDate": "20270117",
      "label": "中日",
      "dayHead": "中日： 2027年1月17日(日)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 8,
          "dayName": "取組日 中日",
          "dayHead": "中日： 2027年1月17日(日)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 8,
          "dayName": "取組日 中日",
          "dayHead": "中日： 2027年1月17日(日)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 9,
      "isoDate": "2027-01-18",
      "pathDate": "20270118",
      "label": "九日目",
      "dayHead": "九日目： 2027年1月18日(月)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 9,
          "dayName": "取組日 九日目",
          "dayHead": "九日目： 2027年1月18日(月)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 9,
          "dayName": "取組日 九日目",
          "dayHead": "九日目： 2027年1月18日(月)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 10,
      "isoDate": "2027-01-19",
      "pathDate": "20270119",
      "label": "十日目",
      "dayHead": "十日目： 2027年1月19日(火)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 10,
          "dayName": "取組日 十日目",
          "dayHead": "十日目： 2027年1月19日(火)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 10,
          "dayName": "取組日 十日目",
          "dayHead": "十日目： 2027年1月19日(火)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 11,
      "isoDate": "2027-01-20",
      "pathDate": "20270120",
      "label": "十一日目",
      "dayHead": "十一日目： 2027年1月20日(水)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 11,
          "dayName": "取組日 十一日目",
          "dayHead": "十一日目： 2027年1月20日(水)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 11,
          "dayName": "取組日 十一日目",
          "dayHead": "十一日目： 2027年1月20日(水)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 12,
      "isoDate": "2027-01-21",
      "pathDate": "20270121",
      "label": "十二日目",
      "dayHead": "十二日目： 2027年1月21日(木)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 12,
          "dayName": "取組日 十二日目",
          "dayHead": "十二日目： 2027年1月21日(木)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 12,
          "dayName": "取組日 十二日目",
          "dayHead": "十二日目： 2027年1月21日(木)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 13,
      "isoDate": "2027-01-22",
      "pathDate": "20270122",
      "label": "十三日目",
      "dayHead": "十三日目： 2027年1月22日(金)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 13,
          "dayName": "取組日 十三日目",
          "dayHead": "十三日目： 2027年1月22日(金)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 13,
          "dayName": "取組日 十三日目",
          "dayHead": "十三日目： 2027年1月22日(金)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 14,
      "isoDate": "2027-01-23",
      "pathDate": "20270123",
      "label": "十四日目",
      "dayHead": "十四日目： 2027年1月23日(土)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 14,
          "dayName": "取組日 十四日目",
          "dayHead": "十四日目： 2027年1月23日(土)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 14,
          "dayName": "取組日 十四日目",
          "dayHead": "十四日目： 2027年1月23日(土)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 15,
      "isoDate": "2027-01-24",
      "pathDate": "20270124",
      "label": "千秋楽",
      "dayHead": "千秋楽： 2027年1月24日(日)",
      "status": "pending",
      "statusMessage": "結果未更新",
      "data": {
        "makuuchi": {
          "day": 15,
          "dayName": "取組日 千秋楽",
          "dayHead": "千秋楽： 2027年1月24日(日)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 15,
          "dayName": "取組日 千秋楽",
          "dayHead": "千秋楽： 2027年1月24日(日)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    }
  ],
  "scheduleDays": [
    {
      "day": 1,
      "isoDate": "2027-01-10",
      "pathDate": "20270110",
      "label": "初日",
      "dayHead": "初日： 2027年1月10日(日)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 1,
          "dayName": "取組日 初日",
          "dayHead": "初日： 2027年1月10日(日)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 1,
          "dayName": "取組日 初日",
          "dayHead": "初日： 2027年1月10日(日)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 2,
      "isoDate": "2027-01-11",
      "pathDate": "20270111",
      "label": "二日目",
      "dayHead": "二日目： 2027年1月11日(月)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 2,
          "dayName": "取組日 二日目",
          "dayHead": "二日目： 2027年1月11日(月)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 2,
          "dayName": "取組日 二日目",
          "dayHead": "二日目： 2027年1月11日(月)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 3,
      "isoDate": "2027-01-12",
      "pathDate": "20270112",
      "label": "三日目",
      "dayHead": "三日目： 2027年1月12日(火)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 3,
          "dayName": "取組日 三日目",
          "dayHead": "三日目： 2027年1月12日(火)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 3,
          "dayName": "取組日 三日目",
          "dayHead": "三日目： 2027年1月12日(火)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 4,
      "isoDate": "2027-01-13",
      "pathDate": "20270113",
      "label": "四日目",
      "dayHead": "四日目： 2027年1月13日(水)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 4,
          "dayName": "取組日 四日目",
          "dayHead": "四日目： 2027年1月13日(水)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 4,
          "dayName": "取組日 四日目",
          "dayHead": "四日目： 2027年1月13日(水)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 5,
      "isoDate": "2027-01-14",
      "pathDate": "20270114",
      "label": "五日目",
      "dayHead": "五日目： 2027年1月14日(木)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 5,
          "dayName": "取組日 五日目",
          "dayHead": "五日目： 2027年1月14日(木)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 5,
          "dayName": "取組日 五日目",
          "dayHead": "五日目： 2027年1月14日(木)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 6,
      "isoDate": "2027-01-15",
      "pathDate": "20270115",
      "label": "六日目",
      "dayHead": "六日目： 2027年1月15日(金)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 6,
          "dayName": "取組日 六日目",
          "dayHead": "六日目： 2027年1月15日(金)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 6,
          "dayName": "取組日 六日目",
          "dayHead": "六日目： 2027年1月15日(金)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 7,
      "isoDate": "2027-01-16",
      "pathDate": "20270116",
      "label": "七日目",
      "dayHead": "七日目： 2027年1月16日(土)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 7,
          "dayName": "取組日 七日目",
          "dayHead": "七日目： 2027年1月16日(土)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 7,
          "dayName": "取組日 七日目",
          "dayHead": "七日目： 2027年1月16日(土)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 8,
      "isoDate": "2027-01-17",
      "pathDate": "20270117",
      "label": "中日",
      "dayHead": "中日： 2027年1月17日(日)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 8,
          "dayName": "取組日 中日",
          "dayHead": "中日： 2027年1月17日(日)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 8,
          "dayName": "取組日 中日",
          "dayHead": "中日： 2027年1月17日(日)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 9,
      "isoDate": "2027-01-18",
      "pathDate": "20270118",
      "label": "九日目",
      "dayHead": "九日目： 2027年1月18日(月)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 9,
          "dayName": "取組日 九日目",
          "dayHead": "九日目： 2027年1月18日(月)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 9,
          "dayName": "取組日 九日目",
          "dayHead": "九日目： 2027年1月18日(月)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 10,
      "isoDate": "2027-01-19",
      "pathDate": "20270119",
      "label": "十日目",
      "dayHead": "十日目： 2027年1月19日(火)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 10,
          "dayName": "取組日 十日目",
          "dayHead": "十日目： 2027年1月19日(火)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 10,
          "dayName": "取組日 十日目",
          "dayHead": "十日目： 2027年1月19日(火)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 11,
      "isoDate": "2027-01-20",
      "pathDate": "20270120",
      "label": "十一日目",
      "dayHead": "十一日目： 2027年1月20日(水)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 11,
          "dayName": "取組日 十一日目",
          "dayHead": "十一日目： 2027年1月20日(水)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 11,
          "dayName": "取組日 十一日目",
          "dayHead": "十一日目： 2027年1月20日(水)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 12,
      "isoDate": "2027-01-21",
      "pathDate": "20270121",
      "label": "十二日目",
      "dayHead": "十二日目： 2027年1月21日(木)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 12,
          "dayName": "取組日 十二日目",
          "dayHead": "十二日目： 2027年1月21日(木)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 12,
          "dayName": "取組日 十二日目",
          "dayHead": "十二日目： 2027年1月21日(木)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 13,
      "isoDate": "2027-01-22",
      "pathDate": "20270122",
      "label": "十三日目",
      "dayHead": "十三日目： 2027年1月22日(金)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 13,
          "dayName": "取組日 十三日目",
          "dayHead": "十三日目： 2027年1月22日(金)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 13,
          "dayName": "取組日 十三日目",
          "dayHead": "十三日目： 2027年1月22日(金)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 14,
      "isoDate": "2027-01-23",
      "pathDate": "20270123",
      "label": "十四日目",
      "dayHead": "十四日目： 2027年1月23日(土)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 14,
          "dayName": "取組日 十四日目",
          "dayHead": "十四日目： 2027年1月23日(土)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 14,
          "dayName": "取組日 十四日目",
          "dayHead": "十四日目： 2027年1月23日(土)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    },
    {
      "day": 15,
      "isoDate": "2027-01-24",
      "pathDate": "20270124",
      "label": "千秋楽",
      "dayHead": "千秋楽： 2027年1月24日(日)",
      "status": "pending",
      "statusMessage": "取組予定未更新",
      "data": {
        "makuuchi": {
          "day": 15,
          "dayName": "取組日 千秋楽",
          "dayHead": "千秋楽： 2027年1月24日(日)",
          "division": "幕内",
          "matches": [],
          "absentees": []
        },
        "juryo": {
          "day": 15,
          "dayName": "取組日 千秋楽",
          "dayHead": "千秋楽： 2027年1月24日(日)",
          "division": "十両",
          "matches": [],
          "absentees": []
        }
      }
    }
  ]
};

export const torikumiArchive = {
  bashoName: torikumiData.bashoName,
  year: torikumiData.year,
  updatedAt: torikumiData.updatedAt,
  resultUpdatedAt: torikumiData.resultUpdatedAt,
  scheduleUpdatedAt: torikumiData.scheduleUpdatedAt,
  resultDays: torikumiData.resultDays ?? [],
  scheduleDays: torikumiData.scheduleDays ?? [],
};

export const torikumiMonthKey = torikumiArchive.scheduleDays[0]?.pathDate.slice(0, 6)
  ?? torikumiArchive.resultDays[0]?.pathDate.slice(0, 6)
  ?? '202603';

export const banzukePath = `/${torikumiMonthKey}-banzuke`;
