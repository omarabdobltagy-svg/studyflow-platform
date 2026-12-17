/**
 * GENERATED FILE — do not edit by hand.
 *
 * The official curriculum structure for the Egyptian Baccalaureate, 2nd year,
 * 2026/2027, read out of the textbooks the Ministry of Education and Technical
 * Education publishes. Nothing here is typed from memory: every unit and every
 * lesson below carries the book it came from and the page it is printed on, and
 * `scripts/build-curriculum-catalog.py` regenerates this file from the books.
 *
 * Source: https://ellibrary.moe.gov.eg/EgyptianBaccalaureate/
 * Books (URL + sha256 + table of contents dump): OFFICIAL_BOOKS below,
 * scripts/curriculum-toc/*.txt.
 */

export type OfficialLessonKind = "reading" | "poetry" | "section";

export type OfficialLesson = {
  lessonNumber: string;
  title: string;
  page: number | null;
  kind: OfficialLessonKind;
};

export type OfficialSection = {
  letter: "A" | "B";
  title: string;
  topics: string[];
};

export type OfficialUnit = {
  unitNumber: number;
  title: string;
  page: number | null;
  lessons: OfficialLesson[];
  sections: OfficialSection[];
};

export type OfficialBook = {
  id: string;
  subjectId: string;
  part: 1 | 2;
  titleAr: string;
  url: string;
  sha256: string;
  units: OfficialUnit[];
};

export const OFFICIAL_CURRICULUM_SOURCE = {
  publisher: "وزارة التربية والتعليم والتعليم الفني",
  library: "https://ellibrary.moe.gov.eg/EgyptianBaccalaureate/",
  academicYear: "2026/2027",
  gradeYear: "الصف الثاني الثانوي – دفعة 2027",
  trackId: "BAC_ENG_CS",
} as const;

export const OFFICIAL_BOOKS: OfficialBook[] = [
  {
    "id": "ARB-P1",
    "subjectId": "ARB_G2_BAC",
    "part": 1,
    "titleAr": "اللغة العربية — الجزء الأول",
    "url": "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/Arabic-EB-part1.pdf",
    "sha256": "6b56072ef566bb5766b9da6d91666557660f7ba4969298a2941aecf779e47a26",
    "units": [
      {
        "unitNumber": 1,
        "title": "العلم والضمير",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "العلم بين القانون والضمير",
            "page": 8,
            "pageRaw": 8,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "الخلق جوهر الفضيلة",
            "page": 26,
            "pageRaw": 26,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "العلم نور",
            "page": 41,
            "pageRaw": 41,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 2,
        "title": "سلطان الكلمة الرقمية",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "التقنية وصناعة الرأي العام",
            "page": 56,
            "pageRaw": 56,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "بين الذوق والعقل",
            "page": 73,
            "pageRaw": 73,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "أثر الكلمة وحفظ اللسان",
            "page": 90,
            "pageRaw": 90,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 3,
        "title": "الإنسان وكرامته",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "حقوق الإنسان بين العالمية والخصوصية",
            "page": 106,
            "pageRaw": 106,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "الحرية الفكرية",
            "page": 124,
            "pageRaw": 124,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "يا أخي الإنسان",
            "page": 143,
            "pageRaw": 143,
            "kind": "reading"
          }
        ],
        "sections": []
      }
    ]
  },
  {
    "id": "ARB-P2",
    "subjectId": "ARB_G2_BAC",
    "part": 2,
    "titleAr": "اللغة العربية — الجزء الثاني",
    "url": "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/Arabic-EB-part2.pdf",
    "sha256": "10377fa7767ecd65a6e8e284542bdc552fb7ee7c7375d8eb68748f749a253b09",
    "units": [
      {
        "unitNumber": 4,
        "title": "بناء الوعي",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "المرأة وبناء الدولة الحديثة",
            "page": 8,
            "pageRaw": 8,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "مصر الحقيقة والمرأة المصري�ة",
            "page": 30,
            "pageRaw": 30,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "أهواك يا وطني",
            "page": 46,
            "pageRaw": 46,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 5,
        "title": "فن التفاوض والقيادة",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "التفاوض إستراتيجية القيادة الواعية",
            "page": 64,
            "pageRaw": 64,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "القيادة أمانة وعدل",
            "page": 84,
            "pageRaw": 84,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "دعوة إلى السلام",
            "page": 100,
            "pageRaw": 100,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 6,
        "title": "الثقافة أسلوب حياة",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "المثقف في العصر الرقمي",
            "page": 120,
            "pageRaw": 120,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "الثقافة أداة لا حلية",
            "page": 139,
            "pageRaw": 139,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "غربة وحنين",
            "page": 157,
            "pageRaw": 157,
            "kind": "reading"
          }
        ],
        "sections": []
      }
    ]
  },
  {
    "id": "HIS-P1",
    "subjectId": "HIS_G2_BAC",
    "part": 1,
    "titleAr": "التاريخ الوطني — الجزء الأول",
    "url": "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/EgyptianHistory-Ar-EB-part1.pdf",
    "sha256": "4ee948b433c2eb9a67ddbe85714ae757673a73fcba2f817af85b4404d0ab3127",
    "units": [
      {
        "unitNumber": 1,
        "title": "مصر بين الماضي والحاضر",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "بناء الدولة المصرية واستمرارها عبر التاريخ",
            "page": 9,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "الدولة المصرية القديمة ومقاومة الاحتلال",
            "page": 21,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "التحولات الكبرى في مصر (العصر الوسيط)",
            "page": 31,
            "kind": "reading"
          },
          {
            "lessonNumber": "4",
            "title": "التحولات الكبرى في مصر (العصر الحديث)",
            "page": 41,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 2,
        "title": "تحولات القوة وبناء الوعي بمصر في العصر الحديث والمعاصر",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "سياسات الاحتلالبمصر في العصر الحديث",
            "page": 55,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "صمود الشعب المصري ومقاومة الاحتلال",
            "page": 64,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "ثورة 32 يوليو والتحولات الكبرى في مصر",
            "page": 73,
            "kind": "reading"
          },
          {
            "lessonNumber": "4",
            "title": "الهوية الوطنية في مواجهة الاستعمار الجديد",
            "page": 83,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 3,
        "title": "مصر وقضايا التحرر الوطني في الوطن العربي وإفريقيا",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "حركات التحرر الوطني ضد الاحتلالالفرنسي والإيطالي في العالم العربي",
            "page": 95,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "حركات التحرر الوطني ضد الاحتلالالبريطاني والإسباني في العالم العربي",
            "page": 105,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "مرتكزات الدور المصري إقليميا ودوليا",
            "page": 112,
            "kind": "reading"
          },
          {
            "lessonNumber": "4",
            "title": "دور مصر في دعم حركات التحرر الوطني",
            "page": 118,
            "kind": "reading"
          }
        ],
        "sections": []
      }
    ]
  },
  {
    "id": "HIS-P2",
    "subjectId": "HIS_G2_BAC",
    "part": 2,
    "titleAr": "التاريخ الوطني — الجزء الثاني",
    "url": "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/EgyptianHistory-Ar-EB-part2.pdf",
    "sha256": "a7dcaf081771495f1ed7fd7957723110845d1209a9dc0d1aaccef6fb481ce0b4",
    "units": [
      {
        "unitNumber": 4,
        "title": "الحرب العالمية الأولى والثانية وتحولات النظام الدولي",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "مقدمات الحرب العالمية الأولى",
            "page": 9,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "الحرب العالمية الأولى: المعارك الكبرى",
            "page": 17,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "مقدمات الحرب العالمية الثانية",
            "page": 25,
            "kind": "reading"
          },
          {
            "lessonNumber": "4",
            "title": "من الحرب العالمية الثانية إلى الحرب الباردة",
            "page": 32,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 5,
        "title": "مصر والقضية الفلسطينية",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "القضية الفلسطينية والتحولات الدولية حتى عام 8491م",
            "page": 45,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "مصر والصراع العربي الإسرائيلي",
            "page": 54,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "حرب أكتوبر 3791م (ملحمة العبور والنصر)",
            "page": 63,
            "kind": "reading"
          },
          {
            "lessonNumber": "4",
            "title": "مصر والقضية الفلسطينية بعد حرب أكتوبر 3791م",
            "page": 74,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 6,
        "title": "السلام العالمي بين الواقع والمأمول",
        "page": null,
        "lessons": [
          {
            "lessonNumber": "1",
            "title": "مفهوم السلام العالمي وتطوره",
            "page": 86,
            "kind": "reading"
          },
          {
            "lessonNumber": "2",
            "title": "تحديات تحقيق السلام العالمي",
            "page": 93,
            "kind": "reading"
          },
          {
            "lessonNumber": "3",
            "title": "المنظمات الدولية والإقليمية ودورها في حفظ السلام العالمي",
            "page": 100,
            "kind": "reading"
          },
          {
            "lessonNumber": "4",
            "title": "دور مصر في دعم السلام العالمي",
            "page": 105,
            "kind": "reading"
          }
        ],
        "sections": []
      }
    ]
  },
  {
    "id": "PROG-P1",
    "subjectId": "PROG_AI_G2_BAC",
    "part": 1,
    "titleAr": "البرمجة والذكاء الاصطناعي — الجزء الأول",
    "url": "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/Programming-ArtificialIntelligence-Ar-EB-part1.pdf",
    "sha256": "813fb6666f558e8a354e1de6e2df053b94f6101c351a0016b68ba7afb8e8f137",
    "units": [
      {
        "unitNumber": 1,
        "title": "تكنولوجيا المعلومات والمجتمع",
        "page": 5,
        "lessons": [
          {
            "lessonNumber": "1-1",
            "title": "تطور تكنولوجيا المعلومات والتحول الاجتماعي",
            "page": 5,
            "kind": "reading"
          },
          {
            "lessonNumber": "1-2",
            "title": "كيف يعمل الذكاء الاصطناعي",
            "page": 13,
            "kind": "reading"
          },
          {
            "lessonNumber": "1-3",
            "title": "الذكاء الاصطناعي في الحياة اليومية والصناعة",
            "page": 19,
            "kind": "reading"
          },
          {
            "lessonNumber": "1-4",
            "title": "القضايا الأخلاقية للذكاء الاصطناعي",
            "page": 25,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 2,
        "title": "الأمن السيبراني",
        "page": 32,
        "lessons": [
          {
            "lessonNumber": "2-1",
            "title": "تقنيات التشفير والمصادقة",
            "page": 32,
            "kind": "reading"
          },
          {
            "lessonNumber": "2-2",
            "title": "تصميم أمن الشبكات",
            "page": 39,
            "kind": "reading"
          },
          {
            "lessonNumber": "2-3",
            "title": "الاستجابة للحوادث وإدارة المخاطر",
            "page": 45,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 3,
        "title": "تطبيقات الويب",
        "page": 51,
        "lessons": [
          {
            "lessonNumber": "3-1",
            "title": "البنية العامة لتطبيقات الويب",
            "page": 51,
            "kind": "reading"
          },
          {
            "lessonNumber": "3-2",
            "title": "طرق الاتصالفي تطبيقات الويب",
            "page": 57,
            "kind": "reading"
          },
          {
            "lessonNumber": "3-3",
            "title": "أساسيات تكنولوجيا الواجهة الأمامية",
            "page": 63,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 4,
        "title": "تصميم الويب والوسائط",
        "page": 69,
        "lessons": [
          {
            "lessonNumber": "4-1",
            "title": "أنواع الوسائط وخصائصها",
            "page": 69,
            "kind": "reading"
          },
          {
            "lessonNumber": "4-2",
            "title": "تصميم المعلومات وتجربة المستخدم للمواقع",
            "page": 75,
            "kind": "reading"
          },
          {
            "lessonNumber": "4-3",
            "title": "أساليب تقييم المواقع الإلكترونية",
            "page": 82,
            "kind": "reading"
          },
          {
            "lessonNumber": "4-4",
            "title": "عملية التحسين التكراري للمواقع",
            "page": 88,
            "kind": "reading"
          }
        ],
        "sections": []
      }
    ]
  },
  {
    "id": "PROG-P2",
    "subjectId": "PROG_AI_G2_BAC",
    "part": 2,
    "titleAr": "البرمجة والذكاء الاصطناعي — الجزء الثاني",
    "url": "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/Programming-ArtificialIntelligence-Ar-EB-part2.pdf",
    "sha256": "527e86ea1f392df90a9079993668e5fa9a02e2dd07570f7200b3b69a9183617b",
    "units": [
      {
        "unitNumber": 1,
        "title": "جمع البيانات وتنقيتها",
        "page": 5,
        "lessons": [
          {
            "lessonNumber": "5-1",
            "title": "طرق جمع البيانات",
            "page": 5,
            "kind": "reading"
          },
          {
            "lessonNumber": "5-2",
            "title": "تنقية البيانات وتحويلها",
            "page": 12,
            "kind": "reading"
          },
          {
            "lessonNumber": "5-3",
            "title": "البيانات المفتوحة وواجهات برمجة التطبيقات",
            "page": 20,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 2,
        "title": "التحليل والتواصل",
        "page": 27,
        "lessons": [
          {
            "lessonNumber": "6-1",
            "title": "الاستدلالالإحصائي",
            "page": 27,
            "kind": "reading"
          },
          {
            "lessonNumber": "6-2",
            "title": "استخدام تحليل الانحدار وتقييمه",
            "page": 35,
            "kind": "reading"
          },
          {
            "lessonNumber": "6-3",
            "title": "تمثيل البيانات المرئي والتواصل",
            "page": 43,
            "kind": "reading"
          }
        ],
        "sections": []
      },
      {
        "unitNumber": 3,
        "title": "التعلم الآلي والذكاء الاصطناعي",
        "page": 51,
        "lessons": [
          {
            "lessonNumber": "7-1",
            "title": "أساسيات التعلم الآلي",
            "page": 51,
            "kind": "reading"
          },
          {
            "lessonNumber": "7-2",
            "title": "الشبكات العصبية والتعلم العميق",
            "page": 60,
            "kind": "reading"
          },
          {
            "lessonNumber": "7-3",
            "title": "نماذج اللغة الكبيرة والذكاء الاصطناعي التوليدي",
            "page": 68,
            "kind": "reading"
          }
        ],
        "sections": []
      }
    ]
  },
  {
    "id": "ENG-P1",
    "subjectId": "ENG1_G2_BAC",
    "part": 1,
    "titleAr": "اللغة الإنجليزية (لغة أولى) — الجزء الأول",
    "url": "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/Eng-L1-EB-Part1.pdf",
    "sha256": "39483b831055caf9ec9f72ccfff47714c82a85755184a6ce8903f434c7361f28",
    "units": [
      {
        "unitNumber": 1,
        "title": "Living Well in a Complex World",
        "page": 12,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "Social Reflection",
            "topics": [
              "Social Media and Self-Image",
              "Exploring Modern Lifestyles"
            ]
          },
          {
            "letter": "B",
            "title": "Shared Responsibility",
            "topics": [
              "Whose Responsibility Is It?",
              "Understanding Mental Health"
            ]
          }
        ]
      },
      {
        "unitNumber": 2,
        "title": "Leisure Time",
        "page": null,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "Leisure in a Digital World",
            "topics": [
              "Screen Time and Young People",
              "Creative Arts as Leisure Activities"
            ]
          },
          {
            "letter": "B",
            "title": "Lifelong Activity",
            "topics": [
              "Sport and Physical Activity as Leisure",
              "Not Exactly a Relaxing Day"
            ]
          }
        ]
      },
      {
        "unitNumber": 3,
        "title": "Echoes of the Past",
        "page": null,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "Historical Landscape",
            "topics": [
              "Sites of Memory",
              "The Museum as a Storyteller"
            ]
          },
          {
            "letter": "B",
            "title": "Documenting History",
            "topics": [
              "The Viral Past",
              "Social Media and Historical Events"
            ]
          }
        ]
      },
      {
        "unitNumber": 4,
        "title": "The Power of Choice",
        "page": null,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "Food Awareness",
            "topics": [
              "Food Waste",
              "Beyond the Brand"
            ]
          },
          {
            "letter": "B",
            "title": "Online Consumption",
            "topics": [
              "Digital Consumption",
              "Black Friday and Sales Culture"
            ]
          }
        ]
      },
      {
        "unitNumber": 5,
        "title": "The Greenhouse Effect",
        "page": 140,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "Climate Change",
            "topics": [
              "The Climate Crisis",
              "Renewable Energy — Powering,"
            ]
          },
          {
            "letter": "B",
            "title": "Egypt’s Green Change Makers",
            "topics": [
              "Greening Projects in Egypt",
              "Individual and Collective Actions"
            ]
          }
        ]
      }
    ]
  },
  {
    "id": "ENG-P2",
    "subjectId": "ENG1_G2_BAC",
    "part": 2,
    "titleAr": "اللغة الإنجليزية (لغة أولى) — الجزء الثاني",
    "url": "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/Eng-L1-EB-Part2.pdf",
    "sha256": "93573d9b5dde9c35220c26ba19fd88266da9d5437f5ed46f39e940c425ba9459",
    "units": [
      {
        "unitNumber": 6,
        "title": "The Space We Share",
        "page": null,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "Global Responsibility",
            "topics": [
              "A World We Borrow",
              "When Needs Compete"
            ]
          },
          {
            "letter": "B",
            "title": "Speaking Up for Others",
            "topics": [
              "Voices for the Voiceless",
              "Global Citizens, Local Actions"
            ]
          }
        ]
      },
      {
        "unitNumber": 7,
        "title": "Discovering Your Passion",
        "page": null,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "Where Passion Begins",
            "topics": [
              "From Hobby to Opportunity",
              "Building a Community Around Your Passion"
            ]
          },
          {
            "letter": "B",
            "title": "What Passion Leaves Behind",
            "topics": [
              "Leaving Your Mark",
              "Time Well Spent: Balancing Passion"
            ]
          }
        ]
      },
      {
        "unitNumber": 8,
        "title": "Pathways to Progress",
        "page": null,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "Bridging Skills and Future Careers",
            "topics": [
              "Vocational Education in Egypt",
              "International Vocational Voices Online"
            ]
          },
          {
            "letter": "B",
            "title": "Building Future Professionals",
            "topics": [
              "The Egyptian Japanese Schools (EJS)",
              "The Skills Employers Really Want"
            ]
          }
        ]
      },
      {
        "unitNumber": 9,
        "title": "Circles of Belonging",
        "page": 101,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "A Sense of Belonging",
            "topics": [
              "Finding My place",
              "Relationships That Help Us Grow"
            ]
          },
          {
            "letter": "B",
            "title": "Inclusion and Community Action",
            "topics": [
              "No One Left Out",
              "Community That Cares"
            ]
          }
        ]
      },
      {
        "unitNumber": 10,
        "title": "Behind the Buy",
        "page": null,
        "lessons": [],
        "sections": [
          {
            "letter": "A",
            "title": "What We Don’t See",
            "topics": [
              "Hidden Cost of a Click",
              "Chasing Validation"
            ]
          },
          {
            "letter": "B",
            "title": "The Price We Don’t Count",
            "topics": [
              "True Price of Fast Fashion",
              "Rethinking What We Buy:"
            ]
          }
        ]
      }
    ]
  }
];
