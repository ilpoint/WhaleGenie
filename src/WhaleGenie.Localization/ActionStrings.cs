using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using WhaleGenie.Core.Execution;

namespace WhaleGenie.Localization;

/// <summary>
/// Chinese text for the action catalogue. Keys are
/// <c>{actionKey}.name</c>, <c>{actionKey}.desc</c> and
/// <c>{actionKey}.{parameter}.label</c> / <c>.hint</c>; anything missing falls
/// back to the English text stored in the catalogue itself.
/// </summary>
internal static class ActionStrings
{
    /// <summary>
    /// The hint the fourteen input actions share for their input-mode picker. They were written
    /// once rather than fourteen times, so a change to how input is described stays in one place.
    /// </summary>
    private const string InputModeHint =
        "键鼠怎么发。前台：发给当前焦点窗口；后台：消息直接投给目标窗口，不抢焦点、不动真实鼠标；"
        + "驱动级：经虚拟 USB 设备发送，需要 usbip-win2 驱动。";

    /// <summary>
    /// The hint every action that takes a position or a rectangle shares for its coordinate-origin
    /// picker, written once for the same reason the input-mode hint is.
    /// </summary>
    private const string AnchorModeHint =
        "这一步在哪里看。屏幕：整个桌面；窗口：目标窗口的客户区，窗口移动或缩放后仍落在同一处。";

    /// <summary>
    /// The same rule as the window actions use, said for a step that reads the screen: the window
    /// the coordinates are counted from is also the window the pixels come out of, so which window
    /// it is matters twice over.
    /// </summary>
    private const string AnchorWindowRuleHint =
        "识别方式选窗口时使用。运行时按这条规则重新找到目标窗口，画面与坐标都取自它。";


    /// <summary>
    /// The switch every mouse action shares for taking its place from the pointer rather than from
    /// numbers, which is what a macro means when the place is wherever the user left the mouse.
    /// </summary>
    private const string AtPointerLabel = "就在指针当前所在位置";

    private const string AtPointerHint =
        "勾上后这一步不写坐标，运行时在指针当时停留的地方完成，也不移动指针。要按用户自己放好的位置"
        + "动作时用它；勾上后上面的“X”“Y”不写进工作流文件，也不再参与。";

    /// <summary>
    /// The hint every step that can hand a result over gives its returns table. It is written once
    /// rather than forty-seven times, so the way a result is named is described in one place: the
    /// name of the note and the name of the result, which the row itself may override.
    /// </summary>
    /// <summary>
    /// The hint the nine actions that pick a mouse button share. Written once rather than nine
    /// times so the wording cannot drift apart.
    /// </summary>
    private const string MouseButtonHint = "用哪个鼠标键，默认左键。";

    private const string ReturnsHintText =
        "勾上这一步要留下的结果：每一项各自成为一个变量，名字默认取这一步的备注与这个结果的名字，"
        + "重名时补上步骤标识，也可以在下面每一行自己改，后面的步骤按这个名字取用。"
        + "一个都不勾也可以，这一步就不留下任何结果。";

    /// <summary>The hint every window action shares for the text it recognises a window by.</summary>
    private const string WindowTitleHint =
        "获取一次目标窗口：标题、进程名、窗口类与句柄一起记下，运行时按选中的一项重新找窗。"
        + "留空表示最前面那个窗口。";

    /// <summary>What an empty match text means to a step that lists windows rather than acting on one.</summary>
    private const string WindowListTitleHint =
        "获取一次目标窗口，运行时按这条规则筛选；留空表示所有窗口（一次列完，不做筛选）。";

    /// <summary>
    /// Where the picture a capture step just took is written out. The two capture steps ask it the
    /// same way, so the line under it is written once.
    /// </summary>
    private const string CaptureFileHint =
        "这张图写到哪个文件；留空就只交给变量、不写文件（默认留空）。格式一律是 PNG，"
        + "同名文件会被替换。";

    /// <summary>The label every window action gives the text its window is recognised by.</summary>
    private const string WindowMatchTextLabel = "窗口";

    /// <summary>
    /// How the writing a step read is held up against the writing it looks for. Written once because
    /// the five ways are the whole program's (the engine's <c>TextCompare</c>): the two actions that
    /// read the screen and the two conditions about writing ask exactly the same question.
    /// </summary>
    private const string TextMatchHint =
        "读到的文字与要查找的文字怎么比，五档：包含（默认）、以…开头、以…结尾、等于、正则匹配，都不区分"
        + "大小写。「等于」在比之前去掉两端的空格，屏幕上读到的字常带着边上的空白。只看一头时用「以…开头」"
        + "或「以…结尾」，不必写正则；这一段要当通配用才选「正则匹配」。这一格留空按「包含」走；手写的工作流"
        + "文件里写了这五档以外的字，这一步失败并写出为什么。";

    /// <summary>The hint the four text-file actions share for their encoding picker.</summary>
    private const string EncodingHintText =
        "文件里的文字按什么编码变成字节。默认 UTF-8，它也是现在通用的写法；带 BOM 的是记事本默认保存的样子；"
        + "GBK 是中文 Windows 自己写文本文件用的编码；UTF-16 是一些老 Windows 程序认的。"
        + "读取时如果文件开头有 BOM，会以 BOM 为准；没有 BOM 又根本不是 UTF-8 的，按本机代码页读"
        + "（中文 Windows 是 GBK），别的机器导出的 CSV 因此也能直接读。";

    private const string EncodingUtf8 = "UTF-8";
    private const string EncodingUtf8Bom = "UTF-8（带 BOM）";
    private const string EncodingGbk = "GBK（中文）";
    private const string EncodingUtf16 = "UTF-16";

    /// <summary>The hint every search-region field shares, in the wording the English one uses.</summary>
    private const string RegionHintText =
        "要看的区域，一行一处。每行四个数字（左、上、宽、高），或一个变量、一条带矩形的记录；"
        + "留空就是整个屏幕（或窗口客户区）。";

    /// <summary>The hint the "which hit" fields share.</summary>
    private const string MatchIndexHint =
        "“命中排序”里的第几个，从 1 开始，默认 1。超出命中数量时这一步按没找到处理。";

    /// <summary>The hint the "which element this one has to sit beside" fields share.</summary>
    private const string AnchorElementHint =
        "这个元素要挨着的另一个元素，写法和上面的选择器一样。留空表示不要锚点，"
        + "同一界面上有几个同名元素时，用它说清是哪一个。";

    /// <summary>The hint the "which side of the anchor" fields share.</summary>
    private const string AnchorSideHint =
        "这个元素要落在锚点元素的哪一边：左边、右边、上边或下边。只看这一条轴，"
        + "上下差一点仍算在左边。只有上面填了锚点元素才算数。";

    /// <summary>The hint the "how far from the anchor" fields share.</summary>
    private const string AnchorGapHint =
        "两个元素之间至少空多少像素，0–10000，默认 0，即贴着边也算。锚点元素找不到时，"
        + "这一步按没找到处理，不会退回随便挑一个。";

    /// <summary>
    /// What every field naming an element of a page starts by saying about itself: the ways of
    /// naming it are written one to a line and tried in that order, and the one thing such a line
    /// holds that is not a selector is a variable's text. What a later line does and does not stand
    /// in for is spelled out here rather than left to be discovered from a run that did not go the
    /// way it was meant to: an element that was found and then refused is not what a fallback is for.
    /// </summary>
    private const string PageTargetHint =
        "选择器一行一条：从上往下依次试，第一条能认出元素的就是这一步用的；多写一条是页面改版之后仍然"
        + "找得到的办法。换下一条只在这一条认不到元素的时候生效，认到了却点不动不换。其中的 变量 会"
        + "替换成它的值。四种按页面上的字认的写法另有名字：label= 表单标签、placeholder= 占位文字、"
        + "alt= 图片说明、title= 提示文字，都按“包含”比、忽略大小写。元素在框架里时，先写 "
        + "frame=<框架的选择器> >> 。";

    /// <summary>
    /// The hint the "which match" fields of the page actions share. What is being counted comes
    /// first, because "the second one" says nothing until it is said of what.
    /// </summary>
    private static string PageMatchIndexHint(string what) =>
        what + "是第几个：选择器可能同时对上多个元素，这里说这一步要的是它们中的第几个，按在页面上出现"
        + "的顺序从 1 数起，默认 1；页面上没有这么多时按没找到处理。";

    /// <summary>
    /// The hint the "narrow down" field of every page action shares: what a condition is for, which
    /// ways of narrowing there are, and what leaving it empty means. Only the words for the element
    /// being meant change from one action to the next, so the rest is written once.
    /// </summary>
    private const string NarrowHint =
        "元素除选择器已确定的属性外还需满足的条件；每行一条，同时成立。可限定元素内部文本、"
        + "所含元素、所在容器，或仅取可见元素；值中可使用变量，未填写的行不生效。";

    /// <summary>
    /// 桌面元素那一族的「还要像什么样」。与网页那条分开写，因为能问的事不一样：这边只问
    /// UI Automation 答得干脆的三件，说不出网页那种「元素里面还有某个元素」。
    /// </summary>
    private const string UiNarrowHint =
        "元素除选择器已确定的属性外还需满足的条件；每行一条，同时成立。可限定元素可见、可用，"
        + "或名称包含（不包含）指定文本；值中可使用 变量。";

    /// <summary>
    /// The hint every action that lists several reference pictures shares for its picker: which of
    /// the pictures the step goes with.
    /// </summary>
    private const string ImageSetHint =
        "上面列出的几张参考图，这一步认哪一张。默认“认出的第一张”，是同一对象有两套画法时的用法；"
        + "“最像的那一张”把每一张都比一遍，取分数最高的一张，用来在两张相像的图标里挑更像的一张；"
        + "“每一张都要”要求这几张同时都在，缺一张就当没找到，这一步只对整套都在的画面动手。"
        + "交回命中时以列在第一张的那张为准，“第几个命中”也在这张里数。";

    /// <summary>The hint every "which way to recognise the picture" picker shares.</summary>
    private const string MatchAlgorithmHint =
        "参考图用哪种方式识别，默认归一化相关。归一化相关：先抵消整体明暗再比对，画面变亮变暗"
        + "仍认得出。相关：不抵消明暗，参考图很小时更稳。逐像素：要求两处几乎一样，纯色图标、"
        + "对话框截图适用。特征比对：把两边明显的特征点配对，画面缩放或有小改动也认得出，"
        + "速度较慢，且只返回一个命中。";

    /// <summary>The hint the fields naming the colours left out of a comparison share.</summary>
    private const string TransparentColoursHint =
        "参考图里这些颜色的像素不参与比对：图标自带的纯色底，或者会变化的部分，例如按钮上的数字、"
        + "会走动的进度条。用吸管从桌面取色，取到的颜色按顺序排在单行下方；每个色块下面的小格是它"
        + "自己的容差，留空就用字段下方的默认「容差 %」。没有颜色时整张图都参与比对。";

    /// <summary>The hint of the switch that finds the colour of the corners by itself.</summary>
    private const string AutoTransparentHint =
        "参考图四个角（左上、右上、左下、右下）是同一个颜色时，自动把它也当作透明色，不必手写："
        + "从截图上裁下来的图标总带着当时的底色，这一档让同一个图标换个底色也认得出。默认开；那个"
        + "颜色本来就是要找的东西的一部分时关掉它。四角按下面那格「容差」比较，默认 0 只认完全相同的四角。";

    /// <summary>The hint the "how near is still that colour" fields of the picture actions share.</summary>
    private const string TransparentToleranceHint =
        "透明色的默认容差：某个颜色没写自己的容差时用它，0–100%，默认 0，即要求颜色完全相同；"
        + "上面那档「自动识别透明色」比较四个角也用它。从截图上取色、或底色带轻微渐变时，"
        + "给到 5–10 更容易认出来。";

    /// <summary>The hint the "least feature pairs" fields share.</summary>
    private const string MinFeaturesHint =
        "只在识别算法选“特征比对”时有效。要配对上多少对特征点才算找到，1–500，越大越严格，"
        + "默认 6。";

    /// <summary>The hint the picture actions share for how their hits are counted.</summary>
    private const string MatchOrderHint =
        "命中按什么顺序编号，也就是「第几个命中」数的是哪一个。默认从左到右、从上到下，另三向从别的角开始数；这一档数位置不数相似度。综合评分：越像越靠前，找图的框同大，只比相似度。离指定点最近按到两格「指定点」的距离数，离画面中心最近从搜索范围中心往外数。同分同距按阅读顺序。随机：打乱。";

    /// <summary>The same for the detection actions, whose boxes differ in size and are weighed in.</summary>
    private const string MatchOrderDetectHint =
        "命中按什么顺序编号，也就是「第几个命中」数的是哪一个。默认从左到右、从上到下，另三向从别的角开始数；这一档数位置不数相似度。综合评分：相似度与框的大小按「分数权重」加权，0 只看框、100 只看分数。离指定点最近按到「指定点」两格的距离数，离画面中心最近从搜索范围中心往外数。同分同距按阅读顺序。随机：打乱。";

    /// <summary>The same for reading writing, which has no directions of its own.</summary>
    private const string MatchOrderReadHint =
        "命中按什么顺序编号，也就是「第几个命中」数的是哪一个。按识别顺序：识别模型读出来的先后，也就是"
        + "人读的顺序；这一族不给四向，因为把读到的字按位置重排会把一行拆开。分数最高：识别分最高的优先。"
        + "面积最大：框最宽的优先，用来取整行而不是一个词。随机：打乱。";

    /// <summary>
    /// The hint the two coordinates of "closest to a point" share: where the point is counted from,
    /// and that either of them may be a value the macro worked out.
    /// </summary>
    private const string NearPointHint =
        "「离指定点最近」按命中中心到这个点的距离数。两格与搜索区域同一基准：屏幕档是屏幕像素，窗口档是"
        + "目标窗口客户区里的像素，窗口挪了它跟着走。可以写变量或算式，例如上一步命中的 x；默认 0，"
        + "两格都留空就是基准的左上角。";

    /// <summary>How much of the weighted score is likeness rather than size.</summary>
    private const string ScoreWeightHint =
        "「综合评分」里分数占多少，0–100%，默认 50。0 只看框的大小，100 只看分数，中间按比例相加；"
        + "分数与面积先各按这一次命中的最大值归一化。";

    /// <summary>
    /// The same for the colour finders, whose hits are all one pixel: they are not offered a
    /// "biggest first", so their hint must not talk about one.
    /// </summary>
    private const string MatchOrderColourHint =
        "命中按什么顺序编号，也就是「第几个命中」数的是哪一个，也就是找色的四向搜索顺序："
        + "从左到右、从上到下（默认），从右到左、从上到下，从左到右、从下往上，从右到左、从下往上。"
        + "默认那种就是人读一页字的顺序；另外三种从别的角开始数，贴着窗口右边或底边排的一排按钮，"
        + "从那个角数第一个才是人眼里的第一个。";

    /// <summary>The hint the three reading actions share for the shape a reading has to have.</summary>
    private const string ExpectedHint =
        "可选的正则：整段读取既要含上面要查找的文字，又要符合这个写法才算命中，默认不限制。"
        + "用于一屏里出现多个相同字样、只认其中一行的场合，例如 HP 120/300 用 ^HP \\d+/\\d+$ 找得到，"
        + "HP 已满 不会误中。写法与“匹配方式”里的正则相同。";

    /// <summary>
    /// What the three reading actions keep of each piece they read: one question asked in three
    /// places, so it is written once and all three answer the same way.
    /// </summary>
    private const string ContentHint =
        "读到的文字留下什么。全部文字照原样保留；只读数字或字母只留对应字符；"
        + "按正则提取只留匹配到的部分。";

    private const string ContentAll = "全部文字";
    private const string ContentDigits = "只读数字";
    private const string ContentLetters = "只留字母";
    private const string ContentChinese = "只留中文";
    private const string ContentLettersAndChinese = "只留字母与中文";
    private const string ContentByPattern = "按正则提取";

    /// <summary>
    /// The field that carries the pattern, asked for only while the reading is set to keep what a
    /// pattern matches: what goes in it is written differently from a piece of writing, so it is not
    /// called the same thing.
    /// </summary>
    private const string ContentPatternLabel = "提取的正则";

    /// <summary>The hint the three reading actions share for that pattern.</summary>
    private const string ContentPatternHint =
        "把每一段读到的文字都套一遍这个正则：匹配不上的段落不要，匹配上的段落只留下括号里的第一组"
        + "（正则里没有括号时留下整个匹配）。写法与“匹配方式”里的正则相同，最前面写 (?i) 不区分"
        + "大小写；留空表示不做提取，读到的文字原样留下。例如 单号：(\\d+) 会把「单号：88231」"
        + "只留下 88231。";

    /// <summary>The hint the three reading actions share for their corrections list.</summary>
    private const string FixTextHint =
        "可选的纠错表：一行一条，写成“模型读到的 = 实际内容”，例如 l00 = 100、O = 0。"
        + "用于识别模型固定读错某种字体的场合；读取结果先按这张表改正，再参与比对。";

    /// <summary>The hint the three reading actions share for the colour the writing is in.</summary>
    private const string ColourFilterHint =
        "可选的文字颜色。填上以后，识别前先把不是这个颜色的像素丢掉，用于带描边、带阴影或压在"
        + "画面上的文字。留空表示画面原样送去识别（默认）。";

    /// <summary>The hint the three reading actions share for how far off that colour may be.</summary>
    private const string ColourToleranceHint =
        "像素与文字颜色的距离在这个范围内仍算文字，0–100，默认 10。文字带渐变或有抗锯齿边缘时"
        + "调大。";

    /// <summary>The label the hit record of every search action goes by.</summary>
    private const string HitRecordLabel = "命中";

    /// <summary>The label of the list of every hit a search action found.</summary>
    private const string EveryHitLabel = "全部命中";

    /// <summary>
    /// The hint the picture-searching actions share for their hit record: one record holding the
    /// same parts whatever was found, so a macro reads the size of a picture the same way it reads
    /// the size of a line of writing.
    /// </summary>
    private const string HitRecordHintImage =
        "这次找到的那一处，一条记录：「x」「y」是正中的位置（动作要点或移到的那个点），「left」"
        + "「top」是矩形左上角（搜索区域从那里开始量），「width」「height」是宽高，「score」是这一处"
        + "的相似度（越大越像，1 表示完全一样），「box」是整块矩形，写成 左,上,宽,高，填进搜索区域"
        + "那一行的变量格即可看同一处。取其中一项用 field(变量, \"x\")。没找到时为空。";

    /// <summary>The same hint for the colour searches, whose hit is a single pixel.</summary>
    private const string HitRecordHintColour =
        "这次找到的那个像素，一条记录：「x」「y」是它的位置，「left」「top」是同一个位置，「width」"
        + "「height」是 1，「score」是这个像素与要找的颜色的接近程度（1 表示完全一样），「box」写成"
        + "左,上,宽,高。取其中一项用 field(变量, \"x\")。没找到时为空。";

    /// <summary>The same hint for the text searches, whose hit also carries what was read.</summary>
    private const string HitRecordHintText =
        "这次读到的那一处，一条记录：「x」「y」是正中的位置（点文字落的就是这里），「left」「top」是"
        + "矩形左上角（搜索区域从那里开始量），「width」「height」是宽高，「text」是这一处读到的文字，"
        + "「score」是识别模型给的读数分数（越大越有把握），「box」是整块矩形，写成 左,上,宽,高。"
        + "取其中一项用 field(变量, \"x\")。没找到时为空。";

    /// <summary>The same hint for the element searches, whose hit carries the element's own text.</summary>
    private const string HitRecordHintElement =
        "这次找到的那个元素，一条记录：「x」「y」是它的正中（后面的步骤按它量位置、点它），「left」"
        + "「top」是它左上角，「width」「height」是它的宽高，「text」是元素自带的文本，「box」是整块"
        + "矩形，写成 左,上,宽,高。取其中一项用 field(变量, \"x\")。没找到时为空。";

    /// <summary>The hint the "every match" results of the search actions share.</summary>
    private const string EveryHitHint =
        "勾上后把这次找到的每一处都记下来，一条命中是一条与上面同样的记录，顺序就是“命中排序”里的"
        + "顺序：“第几个命中”数的就是这一列。可以直接 count() 数一数、get() 取出其中一条、用 forEach "
        + "逐个走一遍。不勾选时只记录选中的那一处。";

    /// <summary>
    /// The hint the detection steps share for the model file: the program brings no model of its own,
    /// so the file written here is the one the step runs, and it is read once and kept.
    /// </summary>
    private const string DetectModelHint =
        "这一步要使用的模型文件，用户自己准备的 YOLOv8 或 YOLO11 检测模型（.onnx）；"
        + "模型输出必须是 YOLO 检测框格式，不是任意 ONNX 分类或分割模型。新版 Ultralytics 导出的 ONNX"
        + "会把类名写在模型里，通常不需要另配标签文件。鲸灵不带模型，写在这里的就是这一步用的那个；"
        + "第一次执行到这一步时读取一次，之后一直留着（同时最多留 3 个）。"
        + "要识别其他对象，或改用在自己数据上训练出的模型，修改此项。";

    /// <summary>The hint the detection steps share for the file that names the model's classes.</summary>
    private const string DetectLabelFileHint =
        "模型的类名表，一个类一行，顺序与模型训练时一致，所以第一行是第 0 类。默认留空：新版 Ultralytics "
        + "导出的 ONNX 会把 names 写在模型里，会自动读取；只有旧模型没有 names，或要覆盖模型里的名字时才填。";

    /// <summary>The hint the detection steps share for the classes they look for.</summary>
    private const string DetectLabelsHint =
        "这一步认哪些类，一行一个，写类名（按模型自带或标签文件里的名字，忽略大小写与两端空格）或类序号。"
        + "默认留空，模型认识的每一类都算；只想认其中几类时填上，认起来也更快。";

    /// <summary>The hint the detection steps share for how sure the model has to be.</summary>
    private const string DetectConfidenceHint =
        "模型的把握到多少才算数，写成 0 到 100 的百分数，默认 25。有把握的对象识别不到就调低，"
        + "经常识别到不存在的对象就调高。模型的把握与图片相似度不是一回事：模型很有把握的框一般在 80 上下。";

    /// <summary>The hint the detection steps share for the square the model reads.</summary>
    private const string DetectInputSizeHint =
        "画面缩放并补边成的正方形边长，单位像素，默认 640，即导出时没指定尺寸的模型要的那一个。"
        + "模型是按别的尺寸导出的（320、480、1280）时改成那个数，否则会读错或无法执行。";

    /// <summary>The hint the detection steps share for how much two boxes may lie over each other.</summary>
    private const string DetectOverlapHint =
        "同一类的两个框重叠超过多少就不再留较不把握的那个，写成 0 到 100 的百分数，默认 45。"
        + "模型对同一对象常给出多个框，这个数就是只留一个。密集排列的对象（人群）调高，"
        + "同一对象被识别两次就调低。";

    /// <summary>
    /// The hint the detection steps share for their hit record: the same parts as any other hit, and
    /// which kind of thing it is beside them.
    /// </summary>
    private const string HitRecordHintDetect =
        "这次认出的那一处，一条记录：「x」「y」是框的正中（点击动作点在这里加上偏移），「left」"
        + "「top」是框的左上角（检测范围从那里开始量），「width」「height」是框的宽高，「score」是"
        + "模型的把握（越大越有把握），「class」是模型给的类序号（从 0 算），「label」是标签文件给"
        + "它的名字（标签文件里没有这一类时为空），「box」是整块矩形，写成 左,上,宽,高。取其中一项用 "
        + "field(变量, \"x\")。没找到时为空。";

    /// <summary>The same hint for the region a detection step reads, under the name that field goes by.</summary>
    private const string DetectRegionHint =
        "检测范围，一行一块，可以填多块。每行填一处地方的左、上、宽、高四个数字，或用“框选”拖出来；"
        + "一行也可以填变量：图片变量（在前面截取的那张图上检测）或写成 left,top,宽,高 的矩形变量，"
        + "还可以填一条带矩形的记录（命中、窗口、元素都行）。矩形变量与记录里的 left、top、width、"
        + "height 是同一组字段。记录里的数是屏幕像素，「识别方式」只挪动写出来的四个数字，"
        + "不会改变记录里的数。"
        + "留空表示整个屏幕（默认）。";

    /// <summary>
    /// The hint the two text-searching actions share for their lowest-score field. The numbers
    /// are what the reading model actually gave on a real screen, because the score is the
    /// model's own and has no range a user could otherwise guess.
    /// </summary>
    private const string MinScoreHint =
        "识别分低于这个数的读取直接丢弃。识别分是识别模型自己的打分，不是百分比，也没有固定"
        + "上下限。实机参考：清晰的文字约 40，模糊到快认不出约 24，花背景上的乱码约 16。"
        + "填 0 表示全部接受（默认）。";

    /// <summary>
    /// The window filter the element actions and the element conditions share. It is the same field
    /// in fourteen of them, so it is written once rather than fourteen times the same sentence.
    /// </summary>
    private const string ElementWindowHint =
        "可选：只在认得出的窗口里找；获取一次窗口，运行时按这条规则重新找它。留空表示在所有窗口里找。";

    /// <summary>How a selector is written, as much of it as every element action says.</summary>
    private const string SelectorPickHint =
        "值里可以写通配符：Button[name='保存*'] 是名字以“保存”开头的按钮，? 表示正好一个字符。"
        + "也可用“拾取元素”直接在屏幕上拾取控件；每次查找都重新找一遍，元素挪了位置也找得到。";

    internal static readonly Dictionary<string, string> Chinese = new()
    {
        // ------------------------------------------------------------------ control
        ["control.waitUntil.name"] = "等待直到",
        ["control.waitUntil.desc"] = "反复判断一个条件，成立之后再继续往下走。",
        ["control.waitUntil.condition.label"] = "条件",
        ["control.waitUntil.condition.hint"] = "布尔表达式，例如 found 或 count > 3；每一轮都重新计算。"
            + "等多久由这一步的「超时」决定（默认 10 分钟，填 0 表示不限），到点判为失败。",
        ["control.waitUntil.intervalMs.label"] = "检查间隔",
        ["control.waitUntil.intervalMs.hint"] = "两次判断之间隔多久，单位是毫秒，范围 0 到 60000，默认 200；留空按屏幕刷新一次的时间。",

        ["control.sequence.name"] = "分组",
        ["control.sequence.desc"] = "把子步骤收成一个可折叠的块，块内仍按顺序执行。",
        ["control.sequence.label.label"] = "名称",
        ["control.sequence.label.hint"] = "可选，步骤列表里显示的名称；留空就显示这个动作的名字。",
        ["control.sequence.steps.label"] = "子步骤",
        ["control.sequence.steps.hint"] = "收在这个分组里的子步骤，块内按顺序执行。",
        ["control.holdInput.name"] = "独占输入",
        ["control.holdInput.desc"] = "这一段里的键鼠连着发完，别的勾了互斥的工作流不会插进来。",
        ["control.holdInput.label.label"] = "名称",
        ["control.holdInput.label.hint"] = "可选，步骤列表里显示的名称；留空就显示这个动作的名字。",
        ["control.holdInput.steps.label"] = "子步骤",
        ["control.holdInput.steps.hint"] = "这一段里连续发键鼠的步骤。",
        ["control.holdBrowser.name"] = "独占浏览器",
        ["control.holdBrowser.desc"] = "这一段里的页面步骤连着做完，别的工作流不会切走标签页。",
        ["control.holdBrowser.label.label"] = "名称",
        ["control.holdBrowser.label.hint"] = "可选，步骤列表里显示的名称；留空就显示这个动作的名字。",
        ["control.holdBrowser.steps.label"] = "子步骤",
        ["control.holdBrowser.steps.hint"] = "这一段里连续使用同一个页面的步骤。",


        ["control.delay.name"] = "延迟",
        ["control.delay.desc"] = "执行下一步之前等待固定时长。",
        ["control.delay.ms.label"] = "等待时长",
        ["control.delay.ms.hint"] = "等待多久，单位是毫秒，默认 1000。随机等待写成 random(400, 1200)。",

        ["control.repeat.name"] = "重复",
        ["control.repeat.desc"] = "把子步骤重复执行固定次数。已知重复次数时使用。",
        ["control.repeat.times.label"] = "次数",
        ["control.repeat.times.hint"] = "重复执行的次数，从 1 起，默认 10。",
        ["control.repeat.intervalMs.label"] = "间隔",
        ["control.repeat.intervalMs.hint"] = "每轮之间等多久，单位是毫秒，默认 10；填 0 表示紧循环。",
        ["control.repeat.body.label"] = "循环体步骤",
        ["control.repeat.body.hint"] = "每轮执行一次的子步骤。",

        ["control.while.name"] = "当…时循环",
        ["control.while.desc"] = "条件成立期间反复执行子步骤。要等某个状态变了才停时用它。",
        ["control.while.condition.label"] = "条件",
        ["control.while.condition.hint"] = "每轮开始前计算一次布尔表达式，成立才执行这一轮。",
        ["control.while.maxIterations.label"] = "最大轮数",
        ["control.while.maxIterations.hint"] = "轮数上限，从 1 起，默认 1000；到这个数就结束这个循环（不算"
            + "失败），用于条件一直成立时兜底，同时在运行日志里写一行警告。",
        ["control.while.intervalMs.label"] = "间隔",
        ["control.while.intervalMs.hint"] = "每轮之间等多久，单位是毫秒，默认 0（不等）。等的时候不判断"
            + "条件，等一下之后才重新判断。",
        ["control.while.returns.label"] = "要留下的结果",
        ["control.while.returns.hint"] = ReturnsHintText,
        ["control.while.body.label"] = "循环体步骤",
        ["control.while.body.hint"] = "条件成立时执行的子步骤。",

        ["control.forEach.name"] = "遍历",
        ["control.forEach.desc"] = "对列表或变量中的每一项各执行一次子步骤。有一批值要逐个处理时用它。",
        ["control.forEach.items.label"] = "列表项",
        ["control.forEach.items.hint"] = "一个列表，或保存列表的 变量。例如 [1, 2, 3]、split(text, \",\") 或 names。",
        ["control.forEach.itemVariable.label"] = "当前项变量",
        ["control.forEach.itemVariable.hint"] = "接收当前这一项的变量名，默认 item，子步骤里可以读它。",
        ["control.forEach.indexVariable.label"] = "序号变量",
        ["control.forEach.indexVariable.hint"] = "可选，接收当前是第几轮的变量名，从 0 数起；留空就不记轮次。",
        ["control.forEach.reverse.label"] = "倒序遍历",
        ["control.forEach.reverse.hint"] = "从最后一项往前遍历，默认关。",
        ["control.forEach.intervalMs.label"] = "间隔",
        ["control.forEach.intervalMs.hint"] = "每轮之间等多久，单位是毫秒，默认 0。",
        ["control.forEach.body.label"] = "循环体步骤",
        ["control.forEach.body.hint"] = "每一项执行一次的子步骤。",

        ["control.for.name"] = "计数循环",
        ["control.for.desc"] = "从一个数数到另一个数，每数一个执行一遍子步骤。需要「现在是第几轮」时用它。",
        ["control.for.rangeFrom.label"] = "起始值",
        ["control.for.rangeFrom.hint"] = "计数器第一次取的值，默认 1，不小于 -1000000。",
        ["control.for.rangeTo.label"] = "结束值",
        ["control.for.rangeTo.hint"] = "计数器最后一次取的值，默认 5，这个值本身也算在内：从 1 数到 3 会执行三次。",
        ["control.for.stepSize.label"] = "步长",
        ["control.for.stepSize.hint"] = "每轮计数器增加多少，默认 1。填负数就是往下数；填 0 表示按起始值与结束值"
            + "自动定方向：起始值大于结束值时往下数。",
        ["control.for.intervalMs.label"] = "间隔",
        ["control.for.intervalMs.hint"] = "每轮之间等多久，单位是毫秒，默认 0。",
        ["control.for.name.label"] = "计数器变量",
        ["control.for.name.hint"] = "接收本轮数值的变量名，默认 i，子步骤里可以读它。",
        ["control.for.body.label"] = "循环体步骤",
        ["control.for.body.hint"] = "每轮执行一次的子步骤。",

        ["control.if.name"] = "条件分支",
        ["control.if.desc"] = "根据条件在两个子步骤块中选择一个执行。",
        ["control.if.condition.label"] = "条件",
        ["control.if.condition.hint"] = "执行到这一步时计算一次布尔表达式：成立就走「满足时」，不成立就走"
            + "「否则」。",
        ["control.if.then.label"] = "满足时",
        ["control.if.then.hint"] = "条件成立时执行的子步骤。",
        ["control.if.else.label"] = "否则",
        ["control.if.else.hint"] = "条件不成立时执行的子步骤。",

        ["control.switch.name"] = "多分支",
        ["control.switch.desc"] = "拿一个值从上到下比对各分支，命中第一个就执行它的步骤，都没命中就走“其他情况”。",
        ["control.switch.switchValue.label"] = "要比对的值",
        ["control.switch.switchValue.hint"] = "执行到这一步时读取一次，用来和各分支填的值比较。从下拉列表里选一个变量，"
            + "也可以直接手输变量名、数字或文本。",
        ["control.switch.switchMode.label"] = "比对方式",
        ["control.switch.switchMode.hint"] = "决定分支里填的值怎么和上面的值比较：等于、不等于、包含、"
            + "开头 / 结尾、大于 / 小于、正则，只能从这个下拉框里选。选“正则匹配”时，"
            + "每条分支的分支值就是那条分支的正则表达式。",
        ["control.switch.switchMode.option.equals"] = "等于",
        ["control.switch.switchMode.option.notEquals"] = "不等于",
        ["control.switch.switchMode.option.contains"] = "包含",
        ["control.switch.switchMode.option.notContains"] = "不包含",
        ["control.switch.switchMode.option.startsWith"] = "开头是",
        ["control.switch.switchMode.option.endsWith"] = "结尾是",
        ["control.switch.switchMode.option.greaterThan"] = "大于",
        ["control.switch.switchMode.option.greaterOrEqual"] = "大于等于",
        ["control.switch.switchMode.option.lessThan"] = "小于",
        ["control.switch.switchMode.option.lessOrEqual"] = "小于等于",
        ["control.switch.switchMode.option.regex"] = "匹配正则",
        ["control.switch.cases.label"] = "分支",
        ["control.switch.cases.hint"] = "一行一个分支，从上到下比对；命中第一个分支后执行该分支，其余分支不再比对。",
        ["control.switch.otherwise.label"] = "其他情况",
        ["control.switch.otherwise.hint"] = "所有分支都没命中时执行的子步骤。",

        ["control.case.name"] = "分支",
        ["control.case.desc"] = "多分支里的一条：它应答哪些值，以及命中后要执行的步骤。",
        ["control.case.values.label"] = "分支值",
        ["control.case.values.hint"] = "这条分支应答的值，从下拉列表里选变量或直接手输，用“;”隔开多个；"
            + "每个值都按上面的比对方式和要比对的值比较。比对方式选了“正则匹配”时，"
            + "这里填的就是正则表达式。",
        ["control.case.body.label"] = "分支步骤",
        ["control.case.body.hint"] = "这条分支命中时执行的子步骤。",

        ["control.try.name"] = "尝试 / 捕获 / 收尾",
        ["control.try.desc"] = "先执行尝试的步骤，失败时改走捕获的步骤，最后无论如何都执行收尾的步骤。",
        ["control.try.body.label"] = "尝试步骤",
        ["control.try.body.hint"] = "先尝试执行的子步骤。",
        ["control.try.catchWhen.label"] = "何时捕获",
        ["control.try.catchWhen.hint"] = "可选布尔表达式，在 caught.key 与 caught.detail 可见时计算一次。"
            + "留空即接住所有失败；表达式不成立时把原来的失败交给上层，收尾步骤照常执行。",
        ["control.try.catch.label"] = "捕获步骤",
        ["control.try.catch.hint"] = "尝试失败时执行的子步骤。",
        ["control.try.finally.label"] = "收尾步骤",
        ["control.try.finally.hint"] = "无论成功、失败还是被跳过都会执行的子步骤。",

        ["control.break.name"] = "跳出",
        ["control.break.desc"] = "立即跳出最内层循环或多分支。",

        ["control.return.name"] = "结束当前工作流",
        ["control.return.desc"] = "当前工作流到此结束，调用它的工作流接着往下走；已经赋过、声明要交回的结果照常交回。",

        ["control.rethrow.name"] = "重新抛出失败",
        ["control.rethrow.desc"] = "把当前捕获步骤接住的失败交给上层，失败键与详情保持不变。",

        ["control.continue.name"] = "继续下一轮",
        ["control.continue.desc"] = "跳过本轮剩余步骤，直接开始下一轮。",

        ["control.stop.name"] = "停止工作流",
        ["control.stop.desc"] = "停止正在运行的工作流。",
        ["control.stop.reason.label"] = "原因",
        ["control.stop.reason.hint"] = "可选，写进日志的一句话，可以填变量或算式。",

        ["control.setVariable.name"] = "设置变量",
        ["control.setVariable.desc"] = "把一个值存进变量，后面的步骤按名字取用；值可以是一个数字、"
            + "一段文字或一个算式，例如 count + 1。",
        ["control.setVariable.name.label"] = "变量名",
        ["control.setVariable.name.hint"] = "局部变量在这里命名；选全局范围时，写一个新名字会在保存这一步时创建全局变量。",
        ["control.setVariable.value.label"] = "值",
        ["control.setVariable.value.hint"] = "要保存的值：数字、文本、变量，或公式，例如 count + 1、"
            + "upper(name) 或 list(1, 2, 3)。",
        ["control.setVariable.scope.label"] = "作用范围",
        ["control.setVariable.scope.hint"] = "这个值放在哪一层，默认局部变量。局部变量只属于本工作流；全局变量由"
            + "所有工作流共享，可在下面直接新建或编辑。",
        ["control.setVariable.scope.option.local"] = "局部变量（仅本工作流）",
        ["control.setVariable.scope.option.global"] = "全局变量（所有工作流共享）",

        ["control.clearVariable.name"] = "清除变量",
        ["control.clearVariable.desc"] = "把一个名字清空：局部变量从本工作流的表里删掉，之后读它和从没写过一样；"
            + "全局变量属于项目、不能删，所以清除是把它的声明初值写回去。",
        ["control.clearVariable.name.label"] = "变量名",
        ["control.clearVariable.name.hint"] = "要清空的名字。清一个不存在的局部变量不会报错；"
            + "全局变量必须先在变量中心创建。",
        ["control.clearVariable.scope.label"] = "作用范围",
        ["control.clearVariable.scope.hint"] = "清哪一层，默认局部变量。全局变量清除后回到它声明的初始值。",
        ["control.clearVariable.scope.option.local"] = "局部变量（仅本工作流）",
        ["control.clearVariable.scope.option.global"] = "全局变量（所有工作流共享）",

        ["control.incrementGlobal.name"] = "增加全局变量",
        ["control.incrementGlobal.desc"] = "给一个全局变量加上一个数，读取和写回是同一步；"
            + "多条工作流同时加也不会丢掉其中一次，加完的数可以从返回值里接住。",
        ["control.incrementGlobal.name.label"] = "全局变量",
        ["control.incrementGlobal.name.hint"] = "要增加的全局变量，必须先在变量中心创建。"
            + "它的值由所有工作流共享，程序运行期间一直保留，不写进项目文件。",
        ["control.incrementGlobal.amount.label"] = "增加多少",
        ["control.incrementGlobal.amount.hint"] = "每次加上的数，可以是负数或公式，例如 step；默认 1。",
        ["control.incrementGlobal.returns.label"] = "要留下的结果",
        ["control.incrementGlobal.returns.hint"] = ReturnsHintText,
        ["control.incrementGlobal.return.value.label"] = "新计数",
        ["control.incrementGlobal.return.value.hint"] = "这一步加完之后的数：后续条件与步骤可以直接用它，不必再读一次全局。",

        ["control.listAdd.name"] = "列表追加",
        ["control.listAdd.desc"] = "在一个列表的末尾加入一个值。",
        ["control.listAdd.name.label"] = "列表变量",
        ["control.listAdd.name.hint"] = "要追加的列表，下拉里列出工作流当前看得见的列表。",
        ["control.listAdd.value.label"] = "追加的值",
        ["control.listAdd.value.hint"] = "放到列表末尾的值，可以填变量或算式。",

        ["control.listInsert.name"] = "列表插入",
        ["control.listInsert.desc"] = "把值插入到列表的指定位置。",
        ["control.listInsert.name.label"] = "列表变量",
        ["control.listInsert.name.hint"] = "要插入的列表，下拉里列出工作流当前看得见的列表。",
        ["control.listInsert.listIndex.label"] = "位置",
        ["control.listInsert.listIndex.hint"] = "插入位置，从 0 数起，0 表示最前面。写 0 到列表长度之间的数；"
            + "超出范围时按最近的一端算。",
        ["control.listInsert.value.label"] = "值",
        ["control.listInsert.value.hint"] = "插入到这个位置的值，原来在这个位置的项往后挪一位。",

        ["control.listRemoveAt.name"] = "列表移除",
        ["control.listRemoveAt.desc"] = "把列表指定位置的项移除。",
        ["control.listRemoveAt.name.label"] = "列表变量",
        ["control.listRemoveAt.name.hint"] = "要移除项的列表，下拉里列出工作流当前看得见的列表。",
        ["control.listRemoveAt.listIndex.label"] = "位置",
        ["control.listRemoveAt.listIndex.hint"] = "要移除的位置，从 0 数起；-1 表示最后一项。",

        ["control.listSet.name"] = "列表改一项",
        ["control.listSet.desc"] = "把列表某一项换成别的值，其他项不动。",
        ["control.listSet.name.label"] = "列表变量",
        ["control.listSet.name.hint"] = "要改的列表，下拉里列出工作流当前看得见的列表。",
        ["control.listSet.listIndex.label"] = "位置",
        ["control.listSet.listIndex.hint"] =
            "要换掉的位置，从 0 数起；-1 表示最后一项。列表没有这个位置时会停下报错，"
            + "而不是当作没事发生。",
        ["control.listSet.value.label"] = "值",
        ["control.listSet.value.hint"] = "放进这个位置的值，其他项不动。",

        ["control.listClear.name"] = "清空列表",
        ["control.listClear.desc"] = "清空列表内容，变量本身保留。",
        ["control.listClear.name.label"] = "列表变量",
        ["control.listClear.name.hint"] = "要清空的列表，下拉里列出工作流当前看得见的列表；变量本身留着，只是里面"
            + "没有项了。",

        ["control.log.name"] = "写日志",
        ["control.log.desc"] = "向鲸灵日志写入一条消息。",
        ["control.log.message.label"] = "消息",
        ["control.log.message.hint"] = "写进日志的文字，可以写多行，也可以填变量或算式。",
        ["control.log.level.label"] = "级别",
        ["control.log.level.hint"] = "这条日志记成哪一级，默认「信息」。",

        ["control.fail.name"] = "判为失败",
        ["control.fail.desc"] = "把这一步记成失败，交给这一步的失败策略处理。",
        ["control.fail.reason.label"] = "失败原因",
        ["control.fail.reason.hint"] = "哪里不对，写进日志，也写进步骤自己的错误值，后面的步骤读得到。",
        ["control.fail.failureKey.label"] = "失败键",
        ["control.fail.failureKey.hint"] = "可选，供捕获条件用 caught.key 比较；必须以 User. 开头。留空时报 Run.StepFailedByMacro。",

        ["control.note.name"] = "说明",
        ["control.note.desc"] = "在工作流中间写一行说明，运行时不做事。",
        ["control.note.note.label"] = "说明",
        ["control.note.note.hint"] = "这一段是干什么的，写给后面读这个工作流的人看。按写下的原文显示："
            + "不替换变量，也不写进日志。",

        ["control.ask.name"] = "询问是否",
        ["control.ask.desc"] = "问一个能用“确定 / 取消”回答的问题，按对方的回答继续；要一行字用「询问文字」。",
        ["control.ask.message.label"] = "问题",
        ["control.ask.message.hint"] = "要问的整句话，工作流等回答时显示给坐在电脑前的人。",
        ["control.ask.detail.label"] = "补充说明",
        ["control.ask.detail.hint"] = "写在问题下面的补充内容，例如工作流接下来要做什么；留空时只显示问题"
            + "本身。",
        ["control.ask.return.confirmed.label"] = "是否确定",
        ["control.ask.return.confirmed.hint"] = "对方点「确定」为真，点「取消」为假；没有人在场可问时"
            + "也是假，触发器发起的运行就是这样。",

        ["control.input.name"] = "询问文字",
        ["control.input.desc"] = "要一行文字，存进变量；只要一个“是 / 否”用「询问是否」。",
        ["control.input.message.label"] = "问题",
        ["control.input.message.hint"] = "要问的整句话，工作流等回答时显示给坐在电脑前的人。",
        ["control.input.default.label"] = "输入框的初始内容",
        ["control.input.default.hint"] = "对方还没打字时输入框里的内容。它只是一个起点，"
            + "对方不修改时它也就是回答。",
        ["control.input.return.text.label"] = "回答",
        ["control.input.return.text.hint"] = "对方写下的内容。对方取消、或者没有人在场可问时为空。",

        ["control.runMacro.name"] = "执行 Subflow",
        ["control.runMacro.desc"] = "调用一个 Subflow（别的工作流或这个工作流自己的 Subflow），效果相当于把它的步骤写在此处，并等待执行完毕。"
            + "Subflow 使用自己的一套变量：这一步按它声明的形参逐个填值，再勾选要取回的结果。",
        ["control.runMacro.macro.label"] = "Subflow",
        ["control.runMacro.macro.hint"] = "要调用哪一个：本项目的工作流，或这个工作流自己的 Subflow 都在下拉里。"
            + "下面的形参与结果由它声明；改名或删除后这里需要跟着改。",
        ["control.runMacro.arguments.label"] = "实参",
        ["control.runMacro.arguments.hint"] = "Subflow 声明了哪些形参，这里就有哪些行："
            + "一行一个名字，后面填这一行传过去的值。留空表示这一步不给它，它用自己的默认值；"
            + "要传一个空串就勾「传空值」，那和留空是两件事。",
        ["control.runMacro.returns.label"] = "要带回的结果",
        ["control.runMacro.returns.hint"] = "勾上 Subflow 声明过、这一步要取回的结果："
            + "每勾一行就得到一个本工作流变量，名字可以在这一行里改。没勾就什么都不带回来。"
            + "这一步等待执行完毕，因此结果写完后即可读取。",
        // --------------------------------------------------------------------- file
        ["file.readText.name"] = "读取文本文件",
        ["file.readText.desc"] = "把文本文件读入变量。",
        ["file.readText.path.label"] = "文件",
        ["file.readText.path.hint"] = "要读取的文件。只写文件名时会相对工作流文件夹解析。",
        ["file.readText.limit.label"] = "只读前几行",
        ["file.readText.limit.hint"] = "「行」结果最多保留多少行，默认 0（全部）；不影响「文本」结果。",
        ["file.readText.skipBlankLines.label"] = "去掉空行",
        ["file.readText.skipBlankLines.hint"] = "从「行」结果去掉空行；「文本」结果保留。",
        ["file.readText.trimLines.label"] = "去掉每行两端的空格",
        ["file.readText.trimLines.hint"] = "去掉「行」结果每行两端的空格；默认关闭。",
        ["file.readText.encoding.label"] = "编码",
        ["file.readText.encoding.hint"] = EncodingHintText,
        ["file.readText.encoding.option.utf8"] = EncodingUtf8,
        ["file.readText.encoding.option.utf8bom"] = EncodingUtf8Bom,
        ["file.readText.encoding.option.gbk"] = EncodingGbk,
        ["file.readText.encoding.option.utf16"] = EncodingUtf16,

        ["file.writeText.name"] = "写入文本",
        ["file.writeText.desc"] = "把文本写入文件，可以替换原内容或追加到末尾。",
        ["file.writeText.path.label"] = "文件",
        ["file.writeText.path.hint"] = "要写入的文件。只写文件名时会相对工作流文件夹解析。",
        ["file.writeText.fileContent.label"] = "文本",
        ["file.writeText.fileContent.hint"] = "要写入的文本。按一个值读取，变量或表达式都可以写成它。",
        ["file.writeText.writeMode.label"] = "写入方式",
        ["file.writeText.writeMode.hint"] = "替换原文件，或把内容接到已有内容后面。默认「替换原内容」。",
        ["file.writeText.writeMode.option.overwrite"] = "替换原内容",
        ["file.writeText.writeMode.option.append"] = "追加到末尾",
        ["file.writeText.newline.label"] = "换行",
        ["file.writeText.newline.hint"] = "要不要在文本前后补一个换行：不加、写完之后补一个，或追加时文件最后一行还没有结束"
            + "时先补一个。默认不加。",
        ["file.writeText.newline.option.none"] = "不加",
        ["file.writeText.newline.option.end"] = "写完换一行",
        ["file.writeText.newline.option.start"] = "追加前先换一行（上一行没结束时）",
        ["file.writeText.encoding.label"] = "编码",
        ["file.writeText.encoding.hint"] = EncodingHintText,
        ["file.writeText.encoding.option.utf8"] = EncodingUtf8,
        ["file.writeText.encoding.option.utf8bom"] = EncodingUtf8Bom,
        ["file.writeText.encoding.option.gbk"] = EncodingGbk,
        ["file.writeText.encoding.option.utf16"] = EncodingUtf16,

        ["file.appendLog.name"] = "追加日志",
        ["file.appendLog.desc"] = "往日志文件的末尾加一行，文件不在就新建。",
        ["file.appendLog.path.label"] = "日志文件",
        ["file.appendLog.path.hint"] = "要写入的日志文件。只写文件名时会相对工作流文件夹解析。",
        ["file.appendLog.logLine.label"] = "这一行",
        ["file.appendLog.logLine.hint"] = "这一行写什么。按一个值读取，变量或表达式都可以写成它；每行末尾自动补一个换行，"
            + "追加时文件最后一行还没有结束会先补一个换行。",
        ["file.appendLog.timestamp.label"] = "前面写上时间",
        ["file.appendLog.timestamp.hint"] = "在每行前面写上日期和时间。默认勾选；事后翻看日志需要它分辨先后。",
        ["file.appendLog.encoding.label"] = "编码",
        ["file.appendLog.encoding.hint"] = EncodingHintText,
        ["file.appendLog.encoding.option.utf8"] = EncodingUtf8,
        ["file.appendLog.encoding.option.utf8bom"] = EncodingUtf8Bom,
        ["file.appendLog.encoding.option.gbk"] = EncodingGbk,
        ["file.appendLog.encoding.option.utf16"] = EncodingUtf16,

        ["file.exists.name"] = "文件是否存在",
        ["file.exists.desc"] = "检查文件或文件夹是否存在。",
        ["file.exists.path.label"] = "文件",
        ["file.exists.path.hint"] = "要查找的文件或文件夹。只写名称时会相对工作流文件夹解析。",

        ["file.delete.name"] = "删除文件",
        ["file.delete.desc"] = "删除一个文件。",
        ["file.delete.path.label"] = "文件",
        ["file.delete.path.hint"] = "要删除的文件。只写文件名时会相对工作流文件夹解析。",
        ["file.delete.toRecycleBin.label"] = "放进回收站",
        ["file.delete.toRecycleBin.hint"] = "把文件放进回收站而不是彻底删除，放进回收站的文件可以还原。默认不勾选。",

        ["file.copy.name"] = "复制文件",
        ["file.copy.desc"] = "把文件复制到另一个位置。",
        ["file.copy.from.label"] = "源文件",
        ["file.copy.from.hint"] = "要复制的文件。只写文件名时会相对工作流文件夹解析。",
        ["file.copy.to.label"] = "目标",
        ["file.copy.to.hint"] = "副本要放到哪里。只写文件名时会相对工作流文件夹解析。",
        ["file.copy.ifExists.label"] = "目标已存在时",
        ["file.copy.ifExists.hint"] = "目标已有同名文件时的做法：替换它、保留原文件（这一步什么也不做），或在文件名后"
            + "补一个编号（report (2).csv）。默认替换它。",
        ["file.copy.ifExists.option.overwrite"] = "替换它",
        ["file.copy.ifExists.option.skip"] = "留着它，什么也不做",
        ["file.copy.ifExists.option.unique"] = "给新文件编号",

        ["file.move.name"] = "移动 / 重命名文件",
        ["file.move.desc"] = "把文件移到别处，同名目录里换个名字就是重命名。",
        ["file.move.from.label"] = "源文件",
        ["file.move.from.hint"] = "要移动的文件。只写文件名时会相对工作流文件夹解析。",
        ["file.move.to.label"] = "目标",
        ["file.move.to.hint"] = "移到哪里，连文件名一起写。只写文件名时会相对工作流文件夹解析。",
        ["file.move.ifExists.label"] = "目标已存在时",
        ["file.move.ifExists.hint"] = "目标已有同名文件时的做法：替换它、保留原文件（这一步什么也不做），或给移过来的"
            + "文件补一个编号（report (2).csv）。默认替换它。",
        ["file.move.ifExists.option.overwrite"] = "替换它",
        ["file.move.ifExists.option.skip"] = "留着它，什么也不做",
        ["file.move.ifExists.option.unique"] = "给移过来的文件编号",

        ["file.createFolder.name"] = "新建文件夹",
        ["file.createFolder.desc"] = "创建文件夹，上面缺的目录会一起建出来。",
        ["file.createFolder.path.label"] = "文件夹",
        ["file.createFolder.path.hint"] = "要创建的文件夹。只写名字时会相对工作流文件夹解析。",

        ["file.path.name"] = "路径处理",
        ["file.path.desc"] = "得到一个路径的组成部分：拼接、拆分，或解析出它所指向的位置。",
        ["file.path.operation.label"] = "要算什么",
        ["file.path.operation.hint"] = "「拼接文件夹和文件名」把路径和下面的名字接起来；其余几项各取路径的一部分，"
            + "或者给出固定位置的文件夹。默认「拼接文件夹和文件名」。",
        ["file.path.operation.option.combine"] = "拼接文件夹和文件名",
        ["file.path.operation.option.folder"] = "所在的文件夹",
        ["file.path.operation.option.name"] = "文件名",
        ["file.path.operation.option.baseName"] = "文件名（不带扩展名）",
        ["file.path.operation.option.extension"] = "扩展名",
        ["file.path.operation.option.full"] = "完整路径",
        ["file.path.operation.option.temp"] = "临时文件夹",
        ["file.path.operation.option.macros"] = "工作流文件夹",
        ["file.path.path.label"] = "路径",
        ["file.path.path.hint"] = "要处理的路径。选两个文件夹相关的项时用不到它。",
        ["file.path.fileName.label"] = "名字",
        ["file.path.fileName.hint"] = "拼接时接在后面的部分。只有「拼接文件夹和文件名」用得到它。",

        ["file.unzip.name"] = "解压",
        ["file.unzip.desc"] = "把 zip 压缩包解压到文件夹。",
        ["file.unzip.from.label"] = "压缩包",
        ["file.unzip.from.hint"] = "要解压的 zip 文件。只写文件名时会相对工作流文件夹解析。",
        ["file.unzip.folder.label"] = "解压到",
        ["file.unzip.folder.hint"] = "内容解压到哪个文件夹，不存在时会建出来。",
        ["file.unzip.ifExists.label"] = "目标已存在时",
        ["file.unzip.ifExists.hint"] = "同名条目已存在时：替换它、保留原文件（跳过该条目），或给解压出来的文件编号。默认替换。",
        ["file.unzip.ifExists.option.overwrite"] = "替换它",
        ["file.unzip.ifExists.option.skip"] = "留着它，跳过该条目",
        ["file.unzip.ifExists.option.unique"] = "给解压出来的文件编号",

        ["file.zip.name"] = "压缩文件夹",
        ["file.zip.desc"] = "把文件夹打包成一个 zip 压缩包。",
        ["file.zip.folder.label"] = "文件夹",
        ["file.zip.folder.hint"] = "要打包的文件夹。只写文件夹名时会相对工作流文件夹解析。",
        ["file.zip.includeTopFolder.label"] = "带上这一层文件夹",
        ["file.zip.includeTopFolder.hint"] = "把文件夹本身也放进压缩包，解压后多出这一层目录。默认不带上，"
            + "解压得到的是文件夹里面的内容。",
        ["file.zip.to.label"] = "压缩包",
        ["file.zip.to.hint"] = "要写出的 zip 文件，已存在时会替换。只写文件名时会相对工作流文件夹解析。",

        ["file.deleteFolder.name"] = "删除文件夹",
        ["file.deleteFolder.desc"] = "删除文件夹；可选择连同其中的内容一起删除。",
        ["file.deleteFolder.path.label"] = "文件夹",
        ["file.deleteFolder.path.hint"] = "要删除的文件夹。只写名字时会相对工作流文件夹解析。",
        ["file.deleteFolder.recurse.label"] = "连里面的内容一起删",
        ["file.deleteFolder.recurse.hint"] = "连同文件夹里的内容一起删除。默认不勾选；不勾选时，文件夹非空则保留原样，"
            + "其中的内容不会被删除。",

        ["file.listFiles.name"] = "列出文件",
        ["file.listFiles.desc"] = "把文件夹里的文件收集成列表。",
        ["file.listFiles.folder.label"] = "文件夹",
        ["file.listFiles.folder.hint"] = "要在其中查找的文件夹。只写名称时会相对工作流文件夹解析。",
        ["file.listFiles.pattern.label"] = "匹配模式",
        ["file.listFiles.pattern.hint"] = "要收集哪些文件，例如 *.txt。可以使用通配符，也可以用分号一次写多个，"
            + "例如 *.txt; report?.xlsx。默认留空，表示所有文件。",
        ["file.listFiles.kind.label"] = "列什么",
        ["file.listFiles.kind.hint"] = "收文件、收文件夹，还是两样都要。默认收文件，和以前一样；"
            + "要给每个子文件夹各做一遍，就得先拿到它们的名字。匹配模式对名字照样生效。",
        ["file.listFiles.kind.option.files"] = "文件",
        ["file.listFiles.kind.option.folders"] = "文件夹",
        ["file.listFiles.kind.option.both"] = "文件和文件夹",
        ["file.listFiles.recurse.label"] = "包含子文件夹",
        ["file.listFiles.recurse.hint"] = "连上面那个文件夹里的子文件夹一起找，默认关：只列出该文件夹内的内容。",
        ["file.listFiles.sortBy.label"] = "排序依据",
        ["file.listFiles.sortBy.hint"] = "按哪一项给文件排序，默认按名称。排在一起的文件（例如同样大小）再按名称排，"
            + "所以同一个文件夹每次列出来的顺序都相同。",
        ["file.listFiles.sortBy.option.name"] = "名称",
        ["file.listFiles.sortBy.option.modified"] = "修改时间",
        ["file.listFiles.sortBy.option.created"] = "创建时间",
        ["file.listFiles.sortBy.option.size"] = "大小",
        ["file.listFiles.sortBy.option.extension"] = "扩展名",
        ["file.listFiles.descending.label"] = "倒过来排",
        ["file.listFiles.descending.hint"] = "把顺序倒过来，最大的、最新的或从 Z 到 A 排在最前面。默认不勾选。",
        ["file.listFiles.depth.label"] = "最多往里几层",
        ["file.listFiles.depth.hint"] = "勾了「包含子文件夹」时最多往里看几层，范围为 0 到 64，默认 0；0 表示一直往下看。",
        ["file.listFiles.withinCount.label"] = "最近改过的",
        ["file.listFiles.withinCount.hint"] = "只留下最近这么多分钟 / 小时 / 天里改动过的文件，「今天改过的文件」就是这么问的。"
            + "范围为 0 到 100000，默认 0；0 表示不限时间。",
        ["file.listFiles.withinUnit.label"] = "单位",
        ["file.listFiles.withinUnit.hint"] = "上面那个数字按什么算，默认「天」。",
        ["file.listFiles.withinUnit.option.minutes"] = "分钟",
        ["file.listFiles.withinUnit.option.hours"] = "小时",
        ["file.listFiles.withinUnit.option.days"] = "天",
        ["file.listFiles.minKb.label"] = "最小多大（KB）",
        ["file.listFiles.minKb.hint"] = "只留下这么大或更大的文件，单位为 KB，范围为 0 到 1000000，默认 0；0 表示不限大小。",
        ["file.listFiles.maxKb.label"] = "最大多大（KB）",
        ["file.listFiles.maxKb.hint"] = "只留下这么大或更小的文件，单位为 KB，范围为 0 到 1000000，默认 0；0 表示不限大小。",
        ["file.listFiles.relative.label"] = "只要文件夹里的路径",
        ["file.listFiles.relative.hint"] = "每一项写成它在这个文件夹里的路径，而不是磁盘上的完整路径。默认不勾选。",

        ["file.readJson.name"] = "读取 JSON",
        ["file.readJson.desc"] = "从 JSON 文件中读取一个值。",
        ["file.readJson.path.label"] = "文件",
        ["file.readJson.path.hint"] = "要读取的 JSON 文件。只写文件名时会相对工作流文件夹解析。",
        ["file.readJson.query.label"] = "位置",
        ["file.readJson.query.hint"] = "值的路径，例如 server.name 或 items[0].id。默认留空，表示整个文件。",

        ["file.writeJson.name"] = "写入 JSON",
        ["file.writeJson.desc"] = "设置 JSON 文件中的一个值，保留其余内容。",
        ["file.writeJson.path.label"] = "文件",
        ["file.writeJson.path.hint"] = "要更新的 JSON 文件。只写文件名时会相对工作流文件夹解析。",
        ["file.writeJson.query.label"] = "位置",
        ["file.writeJson.query.hint"] = "值的路径，例如 server.name。途经的缺失对象会自动创建。",
        ["file.writeJson.writeValue.label"] = "值",
        ["file.writeJson.writeValue.hint"] = "要存入的值。按一个值读取，变量或表达式都可以写成它。",

        ["file.readCsv.name"] = "读取 CSV",
        ["file.readCsv.desc"] = "把 CSV 文件读取成行列表。",
        ["file.readCsv.path.label"] = "文件",
        ["file.readCsv.path.hint"] = "要读取的 CSV 文件。只写文件名时会相对工作流文件夹解析。",
        ["file.readCsv.separator.label"] = "分隔符",
        ["file.readCsv.separator.hint"] = "两个单元格之间的字符，默认「自动识别」。自动识别按文件的第一行判断，"
            + "文本文件里没有地方写明它用的是什么字符，列表里没有的字符写在下面那一格。",
        ["file.readCsv.separator.option.auto"] = "自动识别",
        ["file.readCsv.separator.option.comma"] = "逗号 ,",
        ["file.readCsv.separator.option.semicolon"] = "分号 ;",
        ["file.readCsv.separator.option.tab"] = "制表符",
        ["file.readCsv.separator.option.pipe"] = "竖线 |",
        ["file.readCsv.separator.option.space"] = "空格",
        ["file.readCsv.separatorText.label"] = "或者这个字符",
        ["file.readCsv.separatorText.hint"] = "上面列表里没有的分隔符写在这里，例如 : 或 #。填了就按这里写的来，"
            + "不填就用上面选的，默认留空。",
        ["file.readCsv.hasHeader.label"] = "首行是表头",
        ["file.readCsv.hasHeader.hint"] = "第一行是列名。默认勾选：结果中不含第一行，第一行的名字用来给每一行的单元格命名，"
            + "按名字取单元格靠的就是它。",
        ["file.readCsv.skipBlankLines.label"] = "跳过空行",
        ["file.readCsv.skipBlankLines.hint"] = "空行不算一行，默认勾选。别的程序导出的文件常在末尾留一个空行，"
            + "不跳过就会读出一行空单元格。",
        ["file.readCsv.startRow.label"] = "从第几行开始",
        ["file.readCsv.startRow.hint"] = "从文件的第几行开始读，从 1 数起，默认 1。首行是表头时，表头就是这一行。",
        ["file.readCsv.maxRows.label"] = "最多读几行",
        ["file.readCsv.maxRows.hint"] = "最多读取这么多行，范围为 0 到 1000000，默认 0；0 表示从这里一直读到文件末尾。",
        ["file.readCsv.trimCells.label"] = "去掉单元格空格",
        ["file.readCsv.trimCells.hint"] = "去掉每个单元格两端的空格。默认不勾选；手写的文件里常有这些空格。",
        ["file.readCsv.columns.label"] = "只读这几列",
        ["file.readCsv.columns.hint"] =
            "要保留的列，按表头里的名字写，或者按它所在的字母写：金额、B、金额,B。每一行只留这几列，"
            + "顺序按这里写的来；留空表示所有列。",
        ["file.readCsv.shape.label"] = "结果形状",
        ["file.readCsv.shape.hint"] = "给出每行一条记录的表，或者在只点名了一列时，直接给出那一列的值（一个普通"
            + "列表，可以直接遍历或求和）。默认「每行一条记录」。",
        ["file.readCsv.shape.option.rows"] = "每行一条记录",
        ["file.readCsv.shape.option.values"] = "一列的值",
        ["file.readCsv.matchColumn.label"] = "只读这些行",
        ["file.readCsv.matchColumn.hint"] = "只读这一列的单元格等于下面那个值的行，列名写法与上面一样。"
            + "默认留空，表示每一行都读。",
        ["file.readCsv.matchValue.label"] = "等于",
        ["file.readCsv.matchValue.hint"] = "这些行里那个单元格要等于的值，也可以写成 变量。",
        ["file.readCsv.filterMode.label"] = "匹配方式",
        ["file.readCsv.filterMode.hint"] = "单元格与这个值怎么比：比文字的几档是等于、包含、以…开头、以…结尾、"
            + "正则匹配（与别处用的是同一批词，都不区分大小写，「等于」比之前去掉两端的空格），另有不等于、"
            + "大于、小于那几档，只能从这个下拉框里选。默认「等于」。",
        ["file.readCsv.filterMode.option.equals"] = "等于",
        ["file.readCsv.filterMode.option.notEquals"] = "不等于",
        ["file.readCsv.filterMode.option.contains"] = "包含",
        ["file.readCsv.filterMode.option.startsWith"] = "以…开头",
        ["file.readCsv.filterMode.option.endsWith"] = "以…结尾",
        ["file.readCsv.filterMode.option.greaterThan"] = "大于",
        ["file.readCsv.filterMode.option.greaterOrEqual"] = "大于等于",
        ["file.readCsv.filterMode.option.lessThan"] = "小于",
        ["file.readCsv.filterMode.option.lessOrEqual"] = "小于等于",
        ["file.readCsv.filterMode.option.regex"] = "正则匹配",
        ["file.readCsv.encoding.label"] = "编码",
        ["file.readCsv.encoding.hint"] = EncodingHintText,
        ["file.readCsv.encoding.option.utf8"] = EncodingUtf8,
        ["file.readCsv.encoding.option.utf8bom"] = EncodingUtf8Bom,
        ["file.readCsv.encoding.option.gbk"] = EncodingGbk,
        ["file.readCsv.encoding.option.utf16"] = EncodingUtf16,

        ["file.writeCsv.name"] = "写入 CSV",
        ["file.writeCsv.desc"] = "把行列表写入 CSV 文件。",
        ["file.writeCsv.path.label"] = "文件",
        ["file.writeCsv.path.hint"] = "要写入的 CSV 文件。只写文件名时会相对工作流文件夹解析。",
        ["file.writeCsv.rows.label"] = "行",
        ["file.writeCsv.rows.hint"] = "行列表。每一行本身也可以是一个单元格列表。",
        ["file.writeCsv.header.label"] = "表头行",
        ["file.writeCsv.header.hint"] = "写在数据上面的列名：可以是一个列表，也可以直接用分隔符连成一行写出来。"
            + "追加到一个还不存在的文件时会写上，追加到已有的文件时不写，所以流水账只有一个表头。"
            + "默认留空，表示不写表头。",
        ["file.writeCsv.separator.label"] = "分隔符",
        ["file.writeCsv.separator.hint"] = "两个单元格之间的字符，默认「逗号 ,」。",
        ["file.writeCsv.separator.option.comma"] = "逗号 ,",
        ["file.writeCsv.separator.option.semicolon"] = "分号 ;",
        ["file.writeCsv.separator.option.tab"] = "制表符",
        ["file.writeCsv.separator.option.pipe"] = "竖线 |",
        ["file.writeCsv.separator.option.space"] = "空格",
        ["file.writeCsv.separatorText.label"] = "或者这个字符",
        ["file.writeCsv.separatorText.hint"] = "上面列表里没有的分隔符写在这里，例如 : 或 #。填了就按这里写的来，"
            + "不填就用上面选的，默认留空。",
        ["file.writeCsv.writeMode.label"] = "写入方式",
        ["file.writeCsv.writeMode.hint"] = "替换原文件，或把这几行接在文件已有内容的后面。默认「替换原内容」。",
        ["file.writeCsv.writeMode.option.overwrite"] = "替换原内容",
        ["file.writeCsv.writeMode.option.append"] = "追加到末尾",
        ["file.writeCsv.align.label"] = "按列名放进同名的列",
        ["file.writeCsv.align.hint"] =
            "往一个已经有表格的文件里追加时：每个单元格放进第一行里同名的那一列，"
            + "而不是每行放在同一个位置上。这样文件里有、这一步没写的列不会把后面的内容挤错位。"
            + "这些名字来自上面那一栏表头，文件里没有那个名字时就说出来，而不是随手塞进某一列。",
        ["file.writeCsv.lineEnding.label"] = "换行符",
        ["file.writeCsv.lineEnding.hint"] = "一行以什么字符结束：CRLF 是 Windows 的写法，LF 是其他平台的写法。默认 Windows (CRLF)。",
        ["file.writeCsv.lineEnding.option.windows"] = "Windows (CRLF)",
        ["file.writeCsv.lineEnding.option.unix"] = "Unix (LF)",
        ["file.writeCsv.quoteAll.label"] = "每个单元格都加引号",
        ["file.writeCsv.quoteAll.hint"] = "给所有单元格都加引号，而不是只给需要加引号的加。默认不勾选；"
            + "有些程序只认全部都加引号的写法。",
        ["file.writeCsv.emptyCells.label"] = "空单元格写成",
        ["file.writeCsv.emptyCells.hint"] = "没有内容的单元格怎么写：两个分隔符之间留空，还是写成两个引号。默认两个分隔符之间留空；"
            + "两种写法读回来都是空单元格，引号是给非要看见一个格子的程序用的。",
        ["file.writeCsv.emptyCells.option.bare"] = "两个分隔符之间留空",
        ["file.writeCsv.emptyCells.option.quoted"] = "写成两个引号",
        ["file.writeCsv.encoding.label"] = "编码",
        ["file.writeCsv.encoding.hint"] = EncodingHintText,
        ["file.writeCsv.encoding.option.utf8"] = EncodingUtf8,
        ["file.writeCsv.encoding.option.utf8bom"] = EncodingUtf8Bom,
        ["file.writeCsv.encoding.option.gbk"] = EncodingGbk,
        ["file.writeCsv.encoding.option.utf16"] = EncodingUtf16,

        ["file.saveVariables.name"] = "保存变量快照",
        ["file.saveVariables.desc"] = "把选中的局部或全局变量写入 JSON 文件；这是显式快照，不等同于全局变量的持久化值。",
        ["file.saveVariables.path.label"] = "文件",
        ["file.saveVariables.path.hint"] = "要写入的文件。只写文件名时会相对工作流文件夹解析。",
        ["file.saveVariables.names.label"] = "哪些变量",
        ["file.saveVariables.names.hint"] = "要保存的名称，用逗号分隔。默认留空，表示所有局部变量和共享变量。",

        ["file.loadVariables.name"] = "恢复变量快照",
        ["file.loadVariables.desc"] = "读取由“保存变量快照”写出的文件并恢复变量；这与全局变量的持久化值相互独立。",
        ["file.loadVariables.path.label"] = "文件",
        ["file.loadVariables.path.hint"] = "要读取的文件。只写文件名时会相对工作流文件夹解析。",

        // ------------------------------------------------------------------- data
        ["data.base64Encode.name"] = "Base64 编码",
        ["data.base64Encode.desc"] = "把文本编码成 Base64，放进 URL 或令牌时常用这种形式。",
        ["data.base64Encode.dataText.label"] = "文本",
        ["data.base64Encode.dataText.hint"] = "要编码的文本。按一个值读取，变量或表达式都可以写成它；编码时按 UTF-8 处理。",

        ["data.base64Decode.name"] = "Base64 解码",
        ["data.base64Decode.desc"] = "把 Base64 变回它原本的文本。",
        ["data.base64Decode.dataText.label"] = "Base64",
        ["data.base64Decode.dataText.hint"] = "要解码的 Base64 文本。按一个值读取，变量或表达式都可以写成它；解出来的文本按 UTF-8 读。",

        ["data.hash.name"] = "计算哈希",
        ["data.hash.desc"] = "算出一段文本或一个文件的校验和。",
        ["data.hash.hashAlgorithm.label"] = "算法",
        ["data.hash.hashAlgorithm.hint"] = "用哪种校验和，默认 SHA-256。MD5 和 SHA-1 用来对上别的程序给出的值。",
        ["data.hash.hashAlgorithm.option.md5"] = "MD5",
        ["data.hash.hashAlgorithm.option.sha1"] = "SHA-1",
        ["data.hash.hashAlgorithm.option.sha256"] = "SHA-256",
        ["data.hash.hashAlgorithm.option.sha512"] = "SHA-512",
        ["data.hash.hashSource.label"] = "算什么",
        ["data.hash.hashSource.hint"] = "校验和算在什么上面：下面这一段文本，还是磁盘上的一个文件，"
            + "默认算文本。",
        ["data.hash.hashSource.option.text"] = "一段文本",
        ["data.hash.hashSource.option.file"] = "一个文件",
        ["data.hash.dataText.label"] = "文本",
        ["data.hash.dataText.hint"] = "要算校验和的文本，按 UTF-8 处理。按一个值读取，变量或表达式都可以写成它。",
        ["data.hash.path.label"] = "文件",
        ["data.hash.path.hint"] = "要算校验和的文件。按块读取，所以文件大小不影响这一步能否执行。",

        // ---------------------------------------------------------------- clipboard
        ["clipboard.writeText.name"] = "复制到剪贴板",
        ["clipboard.writeText.desc"] = "把文本放进剪贴板，相当于复制。",
        ["clipboard.writeText.clipboardText.label"] = "文本",
        ["clipboard.writeText.clipboardText.hint"] = "要放进剪贴板的文本。按一个值读取，变量或表达式都可以写成它。",

        ["clipboard.readText.name"] = "读取剪贴板",
        ["clipboard.readText.desc"] = "把剪贴板上的文本读入变量。",

        ["clipboard.readImage.name"] = "读取剪贴板图片",
        ["clipboard.readImage.desc"] = "把剪贴板上的图片读进图像变量。",

        ["clipboard.writeImage.name"] = "复制图片到剪贴板",
        ["clipboard.writeImage.desc"] = "把一张图片放到剪贴板上，等同于复制它。",
        ["clipboard.writeImage.imageSource.label"] = "图片",
        ["clipboard.writeImage.imageSource.hint"] = "可以是图片文件，也可以是前面步骤填好的图像变量。",

        ["clipboard.readFiles.name"] = "读取剪贴板文件",
        ["clipboard.readFiles.desc"] = "把剪贴板上的文件路径读成列表。",

        ["clipboard.writeFiles.name"] = "复制文件到剪贴板",
        ["clipboard.writeFiles.desc"] = "把文件放到剪贴板上，粘贴出来的是文件本身。",
        ["clipboard.writeFiles.files.label"] = "文件",
        ["clipboard.writeFiles.files.hint"] = "路径列表，也可以只写一个路径。只写文件名时会相对工作流文件夹解析；每个文件都要真的存在，"
            + "否则粘贴时会在对方程序里失败。",

        ["clipboard.clear.name"] = "清空剪贴板",
        ["clipboard.clear.desc"] = "清空剪贴板内容。",

        ["clipboard.waitChange.name"] = "等待剪贴板",
        ["clipboard.waitChange.desc"] = "等待剪贴板上有新的内容被复制。",

        ["clipboard.copy.name"] = "复制",
        ["clipboard.copy.desc"] = "发送复制快捷键，并保留复制到的内容。",
        ["clipboard.copy.shortcut.label"] = "快捷键",
        ["clipboard.copy.shortcut.hint"] = "用 + 连接的一组按键，用于复制所选内容，默认 Ctrl+C。",

        ["clipboard.paste.name"] = "粘贴",
        ["clipboard.paste.desc"] = "把文本放进剪贴板，并发送粘贴快捷键。",
        ["clipboard.paste.pasteText.label"] = "文本",
        ["clipboard.paste.pasteText.hint"] = "要粘贴的文本。默认留空，表示直接粘贴剪贴板里已有的内容。",
        ["clipboard.paste.shortcut.label"] = "快捷键",
        ["clipboard.paste.shortcut.hint"] = "用 + 连接的一组按键，用于粘贴，默认 Ctrl+V。",

        // ------------------------------------------------------------------ process
        ["process.start.name"] = "启动程序",
        ["process.start.desc"] = "启动另一个程序，可选择不显示窗口。",
        ["process.start.programFile.label"] = "程序",
        ["process.start.programFile.pathFilter"] = "程序与快捷方式",
        ["process.start.programFile.hint"] = "要启动的程序、脚本或快捷方式。可写完整路径，也可选 .lnk、.url 快捷方式。",
        ["process.start.commandArguments.label"] = "参数",
        ["process.start.commandArguments.hint"] = "传给程序的参数。按一个值读取，空表示不传。",
        ["process.start.workingDirectory.label"] = "工作目录",
        ["process.start.workingDirectory.hint"] = "程序的工作目录。空表示沿用鲸灵的工作目录。",
        ["process.start.hidden.label"] = "隐藏窗口",
        ["process.start.hidden.hint"] = "启动时不显示程序窗口。默认关闭。",
        ["process.start.runAsAdmin.label"] = "以管理员身份运行",
        ["process.start.runAsAdmin.hint"] = "以管理员权限启动。Windows 会弹出自己的确认框，拒绝则这一步失败；提权后的程序不能隐藏窗口。",
        ["process.start.environment.label"] = "环境变量",
        ["process.start.environment.hint"] = "程序的环境变量，一行一个 NAME=value，空表示沿用鲸灵的环境；"
            + "以 # 开头的行会被忽略。自带环境变量时只能写程序本身，不能写文档或快捷方式。",

        ["process.waitFor.name"] = "等待程序",
        ["process.waitFor.desc"] = "等待某个程序开始运行。",
        ["process.waitFor.window.label"] = "程序",
        ["process.waitFor.window.hint"] = "要等的程序。按窗口标题、进程名或句柄认；没有窗口的后台服务、"
            + "控制台程序用进程名就能问到。",

        ["process.waitExit.name"] = "等待程序结束",
        ["process.waitExit.desc"] = "等待本工作流启动的某个程序结束。",
        ["process.waitExit.window.label"] = "程序",
        ["process.waitExit.window.hint"] = "要等它结束的程序，通常直接填「启动程序」交回的 program；"
            + "按进程名认时，没有窗口的控制台程序也能等。开等之前它就得在运行。",

        ["process.exists.name"] = "程序是否在运行",
        ["process.exists.desc"] = "检查某个程序是否正在运行。",
        ["process.exists.window.label"] = "程序",
        ["process.exists.window.hint"] = "要查的程序。按进程名问时，窗口关掉、进程还在仍算在运行；"
            + "按标题或句柄问，问的是那扇窗口还在不在。",

        ["process.list.name"] = "列出程序",
        ["process.list.desc"] = "把正在运行的程序名收集成列表。",

        ["process.info.name"] = "程序信息",
        ["process.info.desc"] = "读取一个正在运行的程序的信息。",
        ["process.info.window.label"] = "程序",
        ["process.info.window.hint"] = "要读哪一个程序的信息。按窗口标题、进程名或句柄认它。",

        ["process.kill.name"] = "结束程序",
        ["process.kill.desc"] = "关闭一个程序，默认先请它正常退出。",
        ["process.kill.window.label"] = "程序",
        ["process.kill.window.hint"] = "要关的程序。选一扇窗口或填句柄，只关它所属的那一个进程；"
            + "只按进程名认，则关掉所有同名的。",
        ["process.kill.force.label"] = "强制关闭",
        ["process.kill.force.hint"] = "直接结束进程，而不是先请它退出。默认不勾选。",

        ["command.run.name"] = "执行命令",
        ["command.run.desc"] = "执行一条命令并收集它的输出。",
        ["command.run.commandFile.label"] = "命令",
        ["command.run.commandFile.hint"] = "要运行的命令，例如 cmd.exe，也可以写完整路径。",
        ["command.run.commandArguments.label"] = "参数",
        ["command.run.commandArguments.hint"] = "传给命令的参数，例如 /c dir。按一个值读取，变量或表达式都可以写成它；默认留空，表示不传参数。",
        ["command.run.workingDirectory.label"] = "工作目录",
        ["command.run.workingDirectory.hint"] = "命令在哪个目录下运行。默认留空，表示沿用鲸灵自己的工作目录。",
        ["command.run.environment.label"] = "环境变量",
        ["command.run.environment.hint"] = "这条命令运行时使用的环境变量，一行一个 NAME=value。默认留空，表示沿用鲸灵自身的环境变量；"
            + "以 # 开头的行会被忽略。",
        ["command.run.standardInput.label"] = "标准输入",
        ["command.run.standardInput.hint"] = "命令从标准输入读取的内容。默认留空，表示不提供任何输入；内容按 UTF-8 发送，"
            + "其中的 变量 会替换为该变量的值。",
        ["command.run.streamOutput.label"] = "输出实时写入日志",
        ["command.run.streamOutput.hint"] = "命令运行期间，它打印的每一行会立即写入运行日志，便于观察耗时较长的构建或脚本的进度。"
            + "默认不勾选；结果变量里仍然是完整输出。",
        ["command.run.outputEncoding.label"] = "输出编码",
        ["command.run.outputEncoding.hint"] = "命令按哪个编码打印，默认按本机自己的代码页读。Windows 自带的程序（cmd.exe、Windows PowerShell、"
            + "Python）输出到管道时用的就是它；Node.js 这类无论在哪个系统都按 UTF-8 输出的程序，"
            + "要在这里改成 UTF-8，否则中文会变成问号。",
        ["command.run.outputEncoding.option.system"] = "本机代码页",
        ["command.run.outputEncoding.option.utf8"] = "UTF-8",
        ["command.run.outputEncoding.option.utf16"] = "UTF-16",

        // ------------------------------------------------------------------ system
        ["system.info.name"] = "系统信息",
        ["system.info.desc"] = "读取关于这台机器的一条信息，例如用户名或某个目录。",
        ["system.info.field.label"] = "字段",
        ["system.info.field.hint"] = "要读取哪一项，默认「用户名」。",
        ["system.info.field.option.userName"] = "用户名",
        ["system.info.field.option.machineName"] = "计算机名",
        ["system.info.field.option.userDomain"] = "域",
        ["system.info.field.option.osVersion"] = "Windows 版本",
        ["system.info.field.option.processorCount"] = "处理器数量",
        ["system.info.field.option.systemFolder"] = "Windows 目录",
        ["system.info.field.option.tempFolder"] = "临时目录",
        ["system.info.field.option.userFolder"] = "用户目录",
        ["system.info.field.option.desktopFolder"] = "桌面",
        ["system.info.field.option.documentsFolder"] = "文档",
        ["system.info.field.option.downloadsFolder"] = "下载",
        ["system.info.field.option.startupFolder"] = "启动目录",
        ["system.info.field.option.appDataFolder"] = "AppData",
        ["system.info.field.option.programFiles"] = "Program Files",
        ["system.info.field.option.networkConnected"] = "网络已连接",
        ["system.info.field.option.networkNames"] = "连接的网卡",
        ["system.info.field.option.localIp"] = "本机 IP",
        ["system.info.field.option.batteryPercent"] = "电池百分比",
        ["system.info.field.option.onAcPower"] = "已接电源",
        ["system.info.field.option.dpi"] = "DPI",
        ["system.info.field.option.dpiPercent"] = "缩放百分比",
        ["system.info.field.option.uptimeSeconds"] = "已开机秒数",
        ["system.info.field.option.idleSeconds"] = "空闲秒数",
        ["system.info.field.option.isElevated"] = "以管理员身份运行",
        ["system.info.field.option.freeRamMb"] = "可用内存（MB）",
        ["system.info.field.option.totalRamMb"] = "内存总量（MB）",
        ["system.info.field.option.freeDiskMb"] = "系统盘剩余（MB）",

        ["screen.list.name"] = "列出显示器",
        ["screen.list.desc"] = "读出桌面是怎么摆的：每一块显示器和它占的那块矩形。",
        ["screen.list.returns.label"] = "要留下的结果",
        ["screen.list.returns.hint"] = ReturnsHintText,
        ["screen.list.return.displays.label"] = "显示器",
        ["screen.list.return.displays.hint"] = "一块显示器一条记录，顺序就是 Windows 列出的顺序："
            + "x、y（这块显示器的中心），然后是 left、top、width、height、right、bottom、primary，"
            + "以及 box，也就是那块矩形写成"
            + "「左,上,宽,高」，区域那一格可以直接用它。主显示器左边的显示器 left 是负数，"
            + "瞄准它时那正是要填的数。取其中一块的一项用 field(get(变量, 0), \"left\")，"
            + "全部走一遍用 forEach。",

        ["system.environment.name"] = "环境变量",
        ["system.environment.desc"] = "读取一个环境变量。",
        ["system.environment.environmentName.label"] = "名称",
        ["system.environment.environmentName.hint"] = "环境变量的名称，不区分大小写。按一个值读取，变量或表达式都可以写成它。",
        ["system.setEnvironment.name"] = "写入环境变量",
        ["system.setEnvironment.desc"] = "写一个环境变量，并让机器知道它变了。",
        ["system.setEnvironment.environmentScope.label"] = "写给谁",
        ["system.setEnvironment.environmentScope.hint"] = "当前用户自己的，还是这台机器上所有用户的。默认当前用户，不需要管理员权限；写给这台机器要管理员权限，此后启动的每个程序都会看到它，已经在运行的程序读不到。",
        ["system.setEnvironment.environmentScope.option.user"] = "当前用户",
        ["system.setEnvironment.environmentScope.option.machine"] = "这台机器上所有用户",
        ["system.setEnvironment.environmentName.label"] = "名称",
        ["system.setEnvironment.environmentName.hint"] = "环境变量的名称，不区分大小写。按一个值读取，变量或表达式都可以写成它。",
        ["system.setEnvironment.environmentValue.label"] = "内容",
        ["system.setEnvironment.environmentValue.hint"] = "这个变量放什么。按一个值读取；空格子会被拦下，要写空值请写一个求值为空的表达式。",
        ["system.readRegistry.name"] = "读取注册表",
        ["system.readRegistry.desc"] = "读取注册表里的一个值。",
        ["system.readRegistry.hive.label"] = "位置",
        ["system.readRegistry.hive.hint"] = "改的是哪一份设置：当前用户自己的，还是这台机器上所有用户共用的。默认当前用户，不需要管理员权限；写到这台机器需要管理员权限，而且会影响此后所有程序。",
        ["system.readRegistry.hive.option.currentUser"] = "当前用户",
        ["system.readRegistry.hive.option.localMachine"] = "这台机器",
        ["system.readRegistry.registryPath.label"] = "键",
        ["system.readRegistry.registryPath.hint"] = "根下面那一串键路径，用反斜杠分隔，例如 Software\\Vendor\\App。根由上一格给出，所以不要写 HKEY_ 开头，两端也不要带反斜杠。",
        ["system.readRegistry.valueName.label"] = "值名",
        ["system.readRegistry.valueName.hint"] = "这个键里的哪一个值。留空表示键自己的默认值，也就是注册表编辑器里写作「(默认)」的那一项。",
        ["system.writeRegistry.name"] = "写入注册表",
        ["system.writeRegistry.desc"] = "往注册表里写一个值；键不存在时会建出来。",
        ["system.writeRegistry.hive.label"] = "位置",
        ["system.writeRegistry.hive.hint"] = "改的是哪一份设置：当前用户自己的，还是这台机器上所有用户共用的。默认当前用户，不需要管理员权限；写到这台机器需要管理员权限，而且会影响此后所有程序。",
        ["system.writeRegistry.hive.option.currentUser"] = "当前用户",
        ["system.writeRegistry.hive.option.localMachine"] = "这台机器",
        ["system.writeRegistry.registryPath.label"] = "键",
        ["system.writeRegistry.registryPath.hint"] = "根下面那一串键路径，用反斜杠分隔，例如 Software\\Vendor\\App。根由上一格给出，所以不要写 HKEY_ 开头，两端也不要带反斜杠。",
        ["system.writeRegistry.valueName.label"] = "值名",
        ["system.writeRegistry.valueName.hint"] = "这个键里的哪一个值。留空表示键自己的默认值，也就是注册表编辑器里写作「(默认)」的那一项。",
        ["system.writeRegistry.registryType.label"] = "值的类型",
        ["system.writeRegistry.registryType.hint"] = "文本、会在程序读取时填上 %名称% 的可展开文本，或 0 到 4294967295 的 32 位数字。",
        ["system.writeRegistry.registryType.option.string"] = "文本",
        ["system.writeRegistry.registryType.option.expandString"] = "可展开文本",
        ["system.writeRegistry.registryType.option.dword"] = "32 位数字",
        ["system.writeRegistry.registryData.label"] = "数据",
        ["system.writeRegistry.registryData.hint"] = "这个值放什么内容。按一个值读取，变量或表达式都可以写成它。",
        ["system.deleteRegistry.name"] = "删除注册表值",
        ["system.deleteRegistry.desc"] = "删掉注册表里的一个值；本来就不在时什么也不做。",
        ["system.deleteRegistry.hive.label"] = "位置",
        ["system.deleteRegistry.hive.hint"] = "改的是哪一份设置：当前用户自己的，还是这台机器上所有用户共用的。默认当前用户，不需要管理员权限；写到这台机器需要管理员权限，而且会影响此后所有程序。",
        ["system.deleteRegistry.hive.option.currentUser"] = "当前用户",
        ["system.deleteRegistry.hive.option.localMachine"] = "这台机器",
        ["system.deleteRegistry.registryPath.label"] = "键",
        ["system.deleteRegistry.registryPath.hint"] = "根下面那一串键路径，用反斜杠分隔，例如 Software\\Vendor\\App。根由上一格给出，所以不要写 HKEY_ 开头，两端也不要带反斜杠。",
        ["system.deleteRegistry.valueName.label"] = "值名",
        ["system.deleteRegistry.valueName.hint"] = "这个键里的哪一个值。留空表示键自己的默认值，也就是注册表编辑器里写作「(默认)」的那一项。",
        ["system.power.name"] = "电源",
        ["system.power.desc"] = "锁屏、关闭显示器、睡眠、注销、重启或关闭这台电脑。",
        ["system.power.powerAction.label"] = "执行",
        ["system.power.powerAction.hint"] = "等同于开始菜单中的电源按钮，默认「锁屏」。锁屏和关闭显示器不会造成任何损失；"
            + "注销、重启和关机会结束正在运行的程序，未保存的内容会随之丢失。",
        ["system.power.powerAction.option.lock"] = "锁屏",
        ["system.power.powerAction.option.monitorOff"] = "关闭显示器",
        ["system.power.powerAction.option.signOut"] = "注销",
        ["system.power.powerAction.option.sleep"] = "睡眠",
        ["system.power.powerAction.option.hibernate"] = "休眠",
        ["system.power.powerAction.option.restart"] = "重启",
        ["system.power.powerAction.option.shutDown"] = "关机",
        ["system.power.powerAction.option.abortShutdown"] = "取消倒计时中的关机",
        ["system.power.graceSeconds.label"] = "提示秒数",
        ["system.power.graceSeconds.hint"] = "重启或关机前给多少秒提醒，范围为 0 到 600，默认 0。屏幕上会出现倒计时，"
            + "倒计时期间可以用「取消倒计时中的关机」或 shutdown /a 撤销；填 0 表示立刻执行。"
            + "其他选项用不到这个值。",
        ["system.volume.name"] = "音量",
        ["system.volume.desc"] = "读取或调整 Windows 正在用的那只音箱的音量。",
        ["system.showDesktop.name"] = "显示桌面",
        ["system.showDesktop.desc"] = "把所有窗口都收起来，或者把收起来的窗口再放回来。",
        ["system.showDesktop.desktopAction.label"] = "执行",
        ["system.showDesktop.desktopAction.hint"] = "把所有有标题的窗口都收起来，或者把已经收起来的窗口放回来："
            + "任务栏最右端那个按钮做的两件事，这里各是一半。工作流要在桌面上做点什么、或者要开一个盖在当前窗口上的"
            + "东西时，先把桌面清出来。它只看得到有标题、看得见的窗口。",
        ["system.showDesktop.desktopAction.option.minimizeAll"] = "收起所有窗口",
        ["system.showDesktop.desktopAction.option.restoreAll"] = "放回来",
        ["system.volume.volumeAction.label"] = "执行",
        ["system.volume.volumeAction.hint"] = "执行哪一项：读取、设为指定值、调大、调小、静音、取消静音，默认「读取」。"
            + "这是整台机器的音量，与键盘上的音量键不同：音量键调的是当前有焦点的那个程序。",
        ["system.volume.volumeAction.option.get"] = "读取",
        ["system.volume.volumeAction.option.set"] = "设为指定值",
        ["system.volume.volumeAction.option.up"] = "调大",
        ["system.volume.volumeAction.option.down"] = "调小",
        ["system.volume.volumeAction.option.mute"] = "静音",
        ["system.volume.volumeAction.option.unmute"] = "取消静音",
        ["system.volume.volumeAction.option.toggleMute"] = "静音/取消静音",
        ["system.volume.levelPercent.label"] = "音量百分比",
        ["system.volume.levelPercent.hint"] = "要设成的音量，范围为 0 到 100，默认 50。只在「设为指定值」时使用。",
        ["system.volume.stepPercent.label"] = "调整幅度",
        ["system.volume.stepPercent.hint"] = "一次调大或调小多少个百分点，范围为 1 到 100，默认 5。只在「调大」和「调小」时使用，"
            + "两端都不会超过 0 和 100。",
        ["system.sound.name"] = "提示音",
        ["system.sound.desc"] = "播放系统自带的提示音，也可以播放一个 wav 文件。",
        ["system.sound.soundSource.label"] = "来源",
        ["system.sound.soundSource.hint"] = "放系统自带的提示音，还是工作流自己带的 wav 文件。系统提示音跟着用户选的声音方案走，"
            + "是他听惯的那一声；文件则原样播放，工作流想说什么、系统提示音说不出来的，用这个。",
        ["system.sound.soundSource.option.system"] = "系统提示音",
        ["system.sound.soundSource.option.file"] = "wav 文件",
        ["system.sound.soundFile.label"] = "声音文件",
        ["system.sound.soundFile.hint"] = "要播放的 wav 文件，按它所在的位置写；相对路径按与别处相同的规则从工作流所在的文件夹算起。"
            + "Windows 自己只放得了 wav，mp3 之类要先转成 wav。这一格可以写变量和表达式。",
        ["system.sound.sound.label"] = "播放",
        ["system.sound.sound.hint"] = "播放哪一种系统提示音，默认「默认提示音」。工作流执行完毕或中途出错时，可以用它发出声音，"
            + "不必在屏幕上留下内容。具体是什么声音跟着系统的声音设置走：已经静音的机器没有声音，"
            + "这一步照样算完成；机器上没有声音设备时这一步会失败并说明原因。",
        ["system.sound.sound.option.default"] = "默认提示音",
        ["system.sound.sound.option.information"] = "信息",
        ["system.sound.sound.option.warning"] = "警告",
        ["system.sound.sound.option.error"] = "错误",
        ["system.sound.sound.option.question"] = "疑问",
        ["system.notify.name"] = "通知",
        ["system.notify.desc"] = "在通知区域旁边弹出一条通知。",
        ["system.notify.heading.label"] = "标题",
        ["system.notify.heading.hint"] = "通知的标题。默认留空，此时用程序自己的名字做标题。",
        ["system.notify.notificationText.label"] = "内容",
        ["system.notify.notificationText.hint"] = "通知的正文。其中的变量按与别处相同的规则替换成值，工作流因此可以直接报告它刚做了什么。",
        ["system.notify.notificationKind.label"] = "类型",
        ["system.notify.notificationKind.hint"] = "这条通知算哪一类，默认「提醒」。机器关闭了通知时它什么都不显示，这一步照样算完成。",
        ["system.notify.notificationKind.option.information"] = "提醒",
        ["system.notify.notificationKind.option.warning"] = "警告",
        ["system.notify.notificationKind.option.error"] = "错误",
        ["system.ime.name"] = "输入法",
        ["system.ime.desc"] = "读取最前面那个窗口的键盘布局，或者把它切到另一种布局。",
        ["system.ime.imeAction.label"] = "执行",
        ["system.ime.imeAction.hint"] = "这几项都作用于当前最前面的窗口，也就是正在输入的那个，默认「当前是哪种布局」。"
            + "工作流在中文布局下发送西文按键，得到的是候选词而不是快捷键，因此先切换到英文布局往往是"
            + "工作流能否可用的关键。中文输入法自身的中英切换只能通过按键完成，Windows 把这个状态记在"
            + "正在输入的那个程序里，发送 Ctrl+Space 或 Shift 即为此事。",
        ["system.ime.imeAction.option.get"] = "当前是哪种布局",
        ["system.ime.imeAction.option.list"] = "列出已安装的布局",
        ["system.ime.imeAction.option.switch"] = "切换到另一种布局",
        ["system.ime.layout.label"] = "布局",
        ["system.ime.layout.hint"] = "要切换到的键盘布局，只在「切换到另一种布局」时出现；写名称的一部分即可，可选名用「列出已安装的布局」查询。",
        ["system.brightness.name"] = "屏幕亮度",
        ["system.brightness.desc"] = "读取或调整屏幕的亮度。",
        ["system.brightness.brightnessAction.label"] = "执行",
        ["system.brightness.brightnessAction.hint"] = "执行哪一项：读取、设为指定值、调亮、调暗，默认「读取」。所有能响应的显示器会一起调整；"
            + "这是通过视频线与显示器直接通信，与显示器上的亮度按钮是同一件事，"
            + "因此笔记本内置屏或没有此功能的显示器可能完全没有响应。",
        ["system.brightness.brightnessAction.option.get"] = "读取",
        ["system.brightness.brightnessAction.option.set"] = "设为指定值",
        ["system.brightness.brightnessAction.option.up"] = "调亮",
        ["system.brightness.brightnessAction.option.down"] = "调暗",
        ["system.brightness.levelPercent.label"] = "亮度百分比",
        ["system.brightness.levelPercent.hint"] = "要设成的亮度，范围为 0 到 100，默认 50。只在「设为指定值」时使用。",
        ["system.brightness.stepPercent.label"] = "调整幅度",
        ["system.brightness.stepPercent.hint"] = "一次调亮或调暗多少个百分点，范围为 1 到 100，默认 10。只在「调亮」和「调暗」时使用，"
            + "两端都不会超过 0 和 100。",

        // ------------------------------------------------------------------ window
        ["window.exists.name"] = "窗口是否存在",
        ["window.exists.desc"] = "检查当前有没有符合窗口规则的窗口。",
        ["window.exists.window.label"] = WindowMatchTextLabel,
        ["window.exists.window.hint"] = WindowTitleHint,

        ["window.waitFor.name"] = "等待窗口",
        ["window.waitFor.desc"] = "等到符合窗口规则的窗口出现为止，超过给定时间算失败。",
        ["window.waitFor.window.label"] = WindowMatchTextLabel,
        ["window.waitFor.window.hint"] = WindowTitleHint,

        ["window.activate.name"] = "激活窗口",
        ["window.activate.desc"] = "把符合窗口规则的窗口调到最前，已最小化时先恢复。",
        ["window.activate.window.label"] = WindowMatchTextLabel,
        ["window.activate.window.hint"] = WindowTitleHint,

        ["window.minimize.name"] = "最小化窗口",
        ["window.minimize.desc"] = "把符合窗口规则的窗口最小化到任务栏。",
        ["window.minimize.window.label"] = WindowMatchTextLabel,
        ["window.minimize.window.hint"] = WindowTitleHint,

        ["window.maximize.name"] = "最大化窗口",
        ["window.maximize.desc"] = "把符合窗口规则的窗口最大化，铺满整个屏幕。",
        ["window.maximize.window.label"] = WindowMatchTextLabel,
        ["window.maximize.window.hint"] = WindowTitleHint,

        ["window.restore.name"] = "还原窗口",
        ["window.restore.desc"] = "把符合窗口规则的窗口从最小化或最大化恢复成正常大小。",
        ["window.restore.window.label"] = WindowMatchTextLabel,
        ["window.restore.window.hint"] = WindowTitleHint,

        ["window.move.name"] = "移动或调整窗口大小",
        ["window.move.desc"] = "把符合条件的窗口移到指定位置或改成指定大小；留空的边保持原值。",
        ["window.move.window.label"] = WindowMatchTextLabel,
        ["window.move.window.hint"] = WindowTitleHint,
        ["window.move.x.label"] = "X",
        ["window.move.x.hint"] = "窗口可见区域左边缘的屏幕横坐标，单位为像素。需要改变窗口的水平位置时填写；"
            + "范围 -100000 到 100000。",
        ["window.move.y.label"] = "Y",
        ["window.move.y.hint"] = "窗口可见区域上边缘的屏幕纵坐标，单位为像素。需要改变窗口的垂直位置时填写；"
            + "范围 -100000 到 100000。",
        ["window.move.width.label"] = "宽度",
        ["window.move.width.hint"] = "窗口可见区域的宽度，单位为像素。需要改变窗口宽度时填写；"
            + "范围 1 到 100000。",
        ["window.move.height.label"] = "高度",
        ["window.move.height.hint"] = "窗口可见区域的高度，单位为像素。需要改变窗口高度时填写；"
            + "范围 1 到 100000。",
        ["window.move.rect.label"] = "矩形",
        ["window.move.rect.hint"] = "一条说明矩形的记录：命中、窗口、截图都带着 left、top、width、height，单位是屏幕像素；要读刚找到或刚截下的那一块时填它。填了记录，旁边四格数字不参与，也不再写进工作流文件。",

        ["window.close.name"] = "关闭窗口",
        ["window.close.desc"] = "请求符合窗口规则的窗口关闭，相当于点它的关闭按钮。",
        ["window.close.window.label"] = WindowMatchTextLabel,
        ["window.close.window.hint"] = WindowTitleHint,

        ["window.list.name"] = "列出窗口",
        ["window.list.desc"] = "把当前打开的窗口收集成一个列表，每个窗口一条记录，可以只留窗口规则认到的那些。",
        ["window.list.window.label"] = WindowMatchTextLabel,
        ["window.list.window.hint"] = WindowListTitleHint,
        ["window.list.details.label"] = "每个窗口都读程序名与类名（慢）",
        ["window.list.details.hint"] =
            "把每个窗口的程序名与窗口类名读进记录的「process」与「class」两格。按标题分辨窗口时用不到它们，"
            + "读一次要给每个窗口问一次系统，所以默认关；要按程序名或按类名分辨窗口时打开它。",

        ["window.info.name"] = "窗口信息",
        ["window.info.desc"] = "读取符合窗口规则的窗口的位置和大小。",
        ["window.info.window.label"] = WindowMatchTextLabel,
        ["window.info.window.hint"] = WindowTitleHint,

        // -------------------------------------------------------------------- input
        ["input.keyPress.name"] = "按键",
        ["input.keyPress.desc"] = "按下并松开一个按键。",
        ["input.keyPress.key.label"] = "按键",
        ["input.keyPress.key.hint"] = "要按下的键，按键盘上印的名字写，例如 F5、Enter 或 A。拿不准拼法时用"
            + "旁边的「键盘」点出来。",
        ["input.keyPress.holdMs.label"] = "按住时长",
        ["input.keyPress.holdMs.hint"] = "按下之后保持多久才松开，单位是毫秒，默认 50。按下就松开、程序来不及"
            + "响应的场合调大。",
        ["input.keyPress.repeat.label"] = "重复次数",
        ["input.keyPress.repeat.hint"] = "这个键一共按几下，从 1 起，默认 1。连着按几下时，两次之间停多久由"
            + "「重复间隔」说。",
        ["input.keyPress.intervalMs.label"] = "间隔",
        ["input.keyPress.intervalMs.hint"] = "两下之间停多久，单位是毫秒，默认 100；填 0 表示连续按下。",

        ["input.keyDown.name"] = "按下按键",
        ["input.keyDown.desc"] = "保持按下某个键，直到对应的“松开按键”步骤。",
        ["input.keyDown.key.label"] = "按键",
        ["input.keyDown.key.hint"] = "要按住的键，写法与「按键」一致。松开它由对应的「松开按键」步骤负责。",

        ["input.waitKey.name"] = "等待按键",
        ["input.waitKey.desc"] = "停在这里，直到按下或松开一个键；不填键名就等下一个按下的键。",
        ["input.waitKey.key.label"] = "按键",
        ["input.waitKey.key.hint"] = "要等的键，按键盘上印的名字写，例如 F8 或 Enter；留空就等下一个按下的键。",
        ["input.waitKey.event.label"] = "等到",
        ["input.waitKey.event.hint"] = "等到按下还是松开：按下是默认。",
        ["input.waitKey.event.option.down"] = "按下",
        ["input.waitKey.event.option.up"] = "松开",
        ["input.waitKey.swallow.label"] = "拦下这个键",
        ["input.waitKey.swallow.hint"] = "为真时，结束等待的那个键不交给前面的程序；其余按键照常。",
        ["input.waitKey.returns.label"] = "要留下的结果",
        ["input.waitKey.returns.hint"] = ReturnsHintText,
        ["input.waitKey.return.key.label"] = "按键",
        ["input.waitKey.return.key.hint"] = "结束等待的那个键，按工作流里的写法给出。",
        ["input.waitKey.return.injected.label"] = "由程序发出",
        ["input.waitKey.return.injected.hint"] = "为真表示这个键是程序发的，不是人按的。",

        ["input.keyUp.name"] = "松开按键",
        ["input.keyUp.desc"] = "松开当前处于按下状态的按键。",
        ["input.keyUp.key.label"] = "按键",
        ["input.keyUp.key.hint"] = "要松开的键，写法与「按键」一致；填前面某一个「按下按键」步骤按住的键。",

        ["input.hotkey.name"] = "组合键",
        ["input.hotkey.desc"] = "按下组合键，例如 Ctrl+Shift+S。",
        ["input.hotkey.keys.label"] = "按键组合",
        ["input.hotkey.keys.hint"] = "要同时按下的键，用 + 连接，例如 Ctrl+Shift+S。旁边的「键盘」可以在画出来"
            + "的键盘上逐个点选：左右两个 Ctrl、左右两个 Shift 分开写，机器也分得清它们。",
        ["input.hotkey.holdMs.label"] = "按住时长",
        ["input.hotkey.holdMs.hint"] = "这组键按下之后保持多久才松开，单位是毫秒，默认 50。",
        ["input.hotkey.repeat.label"] = "重复次数",
        ["input.hotkey.repeat.hint"] = "这一组一共发几次，从 1 起，默认 1。",
        ["input.hotkey.intervalMs.label"] = "间隔",
        ["input.hotkey.intervalMs.hint"] = "两次之间停多久，单位是毫秒，默认 100。",

        ["input.typeText.name"] = "输入文本",
        ["input.typeText.desc"] = "输入一段文字。",
        ["input.typeText.typedText.label"] = "文本",
        ["input.typeText.typedText.hint"] = "要输入的文字，可以写多行，也可以填一个变量或算式。",
        ["input.typeText.intervalMs.label"] = "间隔",
        ["input.typeText.intervalMs.hint"] = "每个字符之间停多久，单位是毫秒，默认 30。输入太快、程序跟不上时"
            + "调大。",

        ["input.keySequence.name"] = "按键序列",
        ["input.keySequence.desc"] = "按顺序发出一串组合键，像游戏里打一套连招那样。",
        ["input.keySequence.keySequence.label"] = "序列",
        ["input.keySequence.keySequence.hint"] = "一行一个组合，按列表顺序发送。按键用旁边的「键盘」点选，拼写不会错"
            + "（左右 Ctrl、左右 Shift 名字不同，机器也分得开）。某一行的按住时长或间隔与整串不一样时，"
            + "就在那一行里单独填；留空表示用整串的值。",
        ["input.keySequence.holdMs.label"] = "每个组合按住",
        ["input.keySequence.holdMs.hint"] = "整串里每个组合保持按下多久，单位是毫秒，默认 50；某一行可以在行内"
            + "另填。",
        ["input.keySequence.gapMs.label"] = "组合之间的间隔",
        ["input.keySequence.gapMs.hint"] = "一个组合与下一个之间等多久，单位毫秒，默认 120；某一行可以在行内另填。太短会把几次按键连成一片，"
            + "太长就不像一套连招；想让间隔每次都不同，用这个框旁边的 ± 填每次运行上下浮动的比例。",
        ["input.keySequence.afterMs.label"] = "整串之后停顿",
        ["input.keySequence.afterMs.hint"] = "最后一个组合发完之后再等多久才走下一步，单位是毫秒，默认 0。",
        ["input.keySequence.repeat.label"] = "整串再来几遍",
        ["input.keySequence.repeat.hint"] = "整串连着发几遍，从 1 起，默认 1。",
        ["input.keySequence.sequenceIntervalMs.label"] = "每遍之间",
        ["input.keySequence.sequenceIntervalMs.hint"] = "两遍之间停多久，单位是毫秒，默认 0。",

        ["input.mouseMove.name"] = "鼠标移动到",
        ["input.mouseMove.desc"] = "把光标移动到屏幕上的指定位置。",
        ["input.mouseMove.x.label"] = "X",
        ["input.mouseMove.x.hint"] = "目标位置的横坐标，按这一步的输入方式量起，单位是像素，默认 0。位置固定时填"
            + "数字；位置会变时在这里填一个变量或算式。",
        ["input.mouseMove.y.label"] = "Y",
        ["input.mouseMove.y.hint"] = "目标位置的纵坐标，按这一步的输入方式量起，单位是像素，默认 0。",
        ["input.mouseMove.place.label"] = "位置",
        ["input.mouseMove.place.hint"] = "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",
        ["input.mouseMove.durationMs.label"] = "用时",
        ["input.mouseMove.durationMs.hint"] = "从指针当前所在处走到目标位置用多久，单位是毫秒，默认 0，即瞬间"
            + "到达。",
        ["input.mouseMove.style.label"] = "移动方式",
        ["input.mouseMove.style.hint"] = "指针怎么走过去，默认直线。弧线：绕开直线走一条曲线。模拟人手：在弧线上再"
            + "加一点抖动，两头慢中间快。走弧线要占时间，所以「用时」填 0 时会按 200 毫秒走。",
        ["input.mouseMove.style.option.direct"] = "直线",
        ["input.mouseMove.style.option.smooth"] = "弧线",
        ["input.mouseMove.style.option.human"] = "模拟人手",

        ["input.mouseMoveRelative.name"] = "鼠标相对移动",
        ["input.mouseMoveRelative.desc"] = "在当前光标位置的基础上偏移一段距离。",
        ["input.mouseMoveRelative.dx.label"] = "横向偏移",
        ["input.mouseMoveRelative.dx.hint"] = "横向移动的像素数，正数向右、负数向左，单位是像素，默认 0，不小于"
            + " -100000。",
        ["input.mouseMoveRelative.dy.label"] = "纵向偏移",
        ["input.mouseMoveRelative.dy.hint"] = "纵向移动的像素数，正数向下、负数向上，单位是像素，默认 0，不小于"
            + " -100000。",
        ["input.mouseMoveRelative.durationMs.label"] = "用时",
        ["input.mouseMoveRelative.durationMs.hint"] = "从指针当前所在处走到偏移后的位置用多久，单位是毫秒，默认"
            + " 0，即瞬间到达。",
        ["input.mouseMoveRelative.style.label"] = "移动方式",
        ["input.mouseMoveRelative.style.hint"] = "指针怎么走过去，默认直线。弧线：绕开直线走一条曲线。模拟人手："
            + "在弧线上再加一点抖动，两头慢中间快。走弧线要占时间，所以「用时」填 0 时会按 200 毫秒走。",
        ["input.mouseMoveRelative.style.option.direct"] = "直线",
        ["input.mouseMoveRelative.style.option.smooth"] = "弧线",
        ["input.mouseMoveRelative.style.option.human"] = "模拟人手",

        ["input.mouseClick.name"] = "鼠标点击",
        ["input.mouseClick.desc"] = "在屏幕指定位置点击鼠标按键。",
        ["input.mouseClick.button.label"] = "按键",
        ["input.mouseClick.button.hint"] = MouseButtonHint,
        ["input.mouseClick.useCursor.label"] = AtPointerLabel,
        ["input.mouseClick.useCursor.hint"] = AtPointerHint,
        ["input.mouseClick.x.label"] = "X",
        ["input.mouseClick.x.hint"] = "点击位置的横坐标，按这一步的输入方式量起，单位是像素，默认 0。位置固定时填"
            + "数字；勾上「就在指针当前所在位置」时这一格不写进工作流文件。",
        ["input.mouseClick.y.label"] = "Y",
        ["input.mouseClick.y.hint"] = "点击位置的纵坐标，按这一步的输入方式量起，单位是像素，默认 0。",
        ["input.mouseClick.place.label"] = "位置",
        ["input.mouseClick.place.hint"] = "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",
        ["input.mouseClick.repeat.label"] = "重复次数",
        ["input.mouseClick.repeat.hint"] = "一共点几下，从 1 起，默认 1。点几下时两次之间停多久由「间隔」说。",
        ["input.mouseClick.intervalMs.label"] = "间隔",
        ["input.mouseClick.intervalMs.hint"] = "两下之间停多久，单位是毫秒，默认 100，即连续点击。",
        ["input.mouseClick.holdMs.label"] = "按住时长",
        ["input.mouseClick.holdMs.hint"] = "按下之后保持多久才松开，单位是毫秒，默认 50；填 0 表示最快的普通点击。对需要"
            + "长按才响应的按钮调大。",
        ["input.mouseClick.variance.label"] = "落点随机范围",
        ["input.mouseClick.variance.hint"] =
            "实际落点与上面写的坐标最多相差多少个像素，默认 0，即正好点在写的位置上。填了数就每次都"
            + "在这个范围内随机取一点，连着点不会落在同一个像素上。数字要小到整个范围仍落在被点的"
            + "对象内部。",
        ["input.mouseClick.moveBack.label"] = "点完把指针移回原处",
        ["input.mouseClick.moveBack.hint"] =
            "点完之后把指针移回点击之前的位置，鼠标就留在用户自己放的地方，默认关。后台模式下屏幕上指针本来"
            + "就没有移动，这个开关不起作用。",

        ["input.mouseDoubleClick.name"] = "鼠标双击",
        ["input.mouseDoubleClick.desc"] = "在屏幕指定位置双击鼠标按键。",
        ["input.mouseDoubleClick.button.label"] = "按键",
        ["input.mouseDoubleClick.button.hint"] = MouseButtonHint,
        ["input.mouseDoubleClick.useCursor.label"] = AtPointerLabel,
        ["input.mouseDoubleClick.useCursor.hint"] = AtPointerHint,
        ["input.mouseDoubleClick.x.label"] = "X",
        ["input.mouseDoubleClick.x.hint"] = "双击位置的横坐标，按这一步的输入方式量起，单位是像素，默认 0。位置固定"
            + "时填数字；勾上「就在指针当前所在位置」时这一格不写进工作流文件。",
        ["input.mouseDoubleClick.y.label"] = "Y",
        ["input.mouseDoubleClick.y.hint"] = "双击位置的纵坐标，按这一步的输入方式量起，单位是像素，默认 0。",
        ["input.mouseDoubleClick.place.label"] = "位置",
        ["input.mouseDoubleClick.place.hint"] = "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",
        ["input.mouseDoubleClick.repeat.label"] = "重复次数",
        ["input.mouseDoubleClick.repeat.hint"] = "连着双击几次，从 1 起，默认 1，即一次双击。",
        ["input.mouseDoubleClick.intervalMs.label"] = "间隔",
        ["input.mouseDoubleClick.intervalMs.hint"] = "两次双击之间停多久，单位是毫秒，默认 200。",
        ["input.mouseDoubleClick.variance.label"] = "落点随机范围",
        ["input.mouseDoubleClick.variance.hint"] =
            "实际落点与上面写的坐标最多相差多少个像素，默认 0，即正好点在写的位置上。填了数就"
            + "每次双击都在这个范围内随机取一点。",
        ["input.mouseDoubleClick.moveBack.label"] = "点完把指针移回原处",
        ["input.mouseDoubleClick.moveBack.hint"] =
            "点完之后把指针移回双击之前的位置，鼠标就留在用户自己放的地方，默认关。后台模式下屏幕上指针本来"
            + "就没有移动，这个开关不起作用。",

        ["input.mouseDown.name"] = "按下鼠标",
        ["input.mouseDown.desc"] = "保持按住鼠标按键，直到对应的“松开鼠标”步骤。",
        ["input.mouseDown.button.label"] = "按键",
        ["input.mouseDown.button.hint"] = MouseButtonHint,
        ["input.mouseDown.useCursor.label"] = AtPointerLabel,
        ["input.mouseDown.useCursor.hint"] = AtPointerHint,
        ["input.mouseDown.x.label"] = "X",
        ["input.mouseDown.x.hint"] = "按下位置的横坐标，按这一步的输入方式量起，单位是像素，默认 0。勾上「就在指针"
            + "当前所在位置」时这一格不写进工作流文件。",
        ["input.mouseDown.y.label"] = "Y",
        ["input.mouseDown.y.hint"] = "按下位置的纵坐标，按这一步的输入方式量起，单位是像素，默认 0。",
        ["input.mouseDown.place.label"] = "位置",
        ["input.mouseDown.place.hint"] = "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",

        ["input.mouseUp.name"] = "松开鼠标",
        ["input.mouseUp.desc"] = "松开当前处于按住状态的鼠标按键。",
        ["input.mouseUp.button.label"] = "按键",
        ["input.mouseUp.button.hint"] = MouseButtonHint,
        ["input.mouseUp.useCursor.label"] = AtPointerLabel,
        ["input.mouseUp.useCursor.hint"] = AtPointerHint,
        ["input.mouseUp.x.label"] = "X",
        ["input.mouseUp.x.hint"] = "松开位置的横坐标，按这一步的输入方式量起，单位是像素，默认 0。勾上「就在指针"
            + "当前所在位置」时这一格不写进工作流文件。",
        ["input.mouseUp.y.label"] = "Y",
        ["input.mouseUp.y.hint"] = "松开位置的纵坐标，按这一步的输入方式量起，单位是像素，默认 0。",
        ["input.mouseUp.place.label"] = "位置",
        ["input.mouseUp.place.hint"] = "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",

        ["input.mouseScroll.name"] = "鼠标滚轮",
        ["input.mouseScroll.desc"] = "滚动鼠标滚轮。",
        ["input.mouseScroll.direction.label"] = "方向",
        ["input.mouseScroll.direction.hint"] = "滚轮往哪边滚，默认向下。",
        ["input.mouseScroll.unit.label"] = "滚轮单位",
        ["input.mouseScroll.unit.hint"] = "滚多远按什么计算，默认格。格是滚轮平时一次转动的量；像素把同样的转动量"
            + "分得更细，120 像素等于一格。只看整数格的程序可能会忽略不足一格的部分。",
        ["input.mouseScroll.unit.option.notches"] = "格",
        ["input.mouseScroll.unit.option.pixels"] = "像素",
        ["input.mouseScroll.amount.label"] = "数量",
        ["input.mouseScroll.amount.hint"] = "滚多远，按上面的单位计算，从 1 起，默认 3。",
        ["input.mouseScroll.smoothMs.label"] = "平滑时长",
        ["input.mouseScroll.smoothMs.hint"] = "把这次滚动分摊到这段时间里分小段发送，单位是毫秒，默认 200；填 0 表示一次"
            + "滚完。程序自己带动画时用它。",
        ["input.mouseScroll.x.label"] = "X",
        ["input.mouseScroll.x.hint"] = "滚动位置的横坐标，按这一步的输入方式量起，单位是像素，默认 0。勾上「就在指针"
            + "当前所在位置」时这一格不写进工作流文件。",
        ["input.mouseScroll.y.label"] = "Y",
        ["input.mouseScroll.y.hint"] = "滚动位置的纵坐标，按这一步的输入方式量起，单位是像素，默认 0。",
        ["input.mouseScroll.place.label"] = "位置",
        ["input.mouseScroll.place.hint"] = "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",
        ["input.mouseScroll.useCursor.label"] = AtPointerLabel,
        ["input.mouseScroll.useCursor.hint"] = AtPointerHint,
        ["input.mouseScroll.repeat.label"] = "重复次数",
        ["input.mouseScroll.repeat.hint"] = "这么大的滚动量发几次，从 1 起，默认 1。",
        ["input.mouseScroll.intervalMs.label"] = "间隔",
        ["input.mouseScroll.intervalMs.hint"] = "两次之间停多久，单位是毫秒，默认 120。",

        ["input.mouseDrag.name"] = "鼠标拖拽",
        ["input.mouseDrag.desc"] = "在起点按下，拖至终点后松开。",
        ["input.mouseDrag.startX.label"] = "起点 X",
        ["input.mouseDrag.startX.hint"] = "拖拽从哪一列开始，按这一步的输入方式量起，单位是像素，默认 0。"
            + "「框选区域」把两端一次填满：拖出来的那个矩形的左上角填在这里。",
        ["input.mouseDrag.startY.label"] = "起点 Y",
        ["input.mouseDrag.startY.hint"] = "拖拽从哪一行开始，和起点的横坐标一样量，单位是像素，默认 0。",
        ["input.mouseDrag.startPlace.label"] = "起点",
        ["input.mouseDrag.startPlace.hint"] = "一条说明起点的记录：命中、窗口、元素都带着 x、y，取的是那块矩形的中心，单位是屏幕像素。填了记录，起点两格数字不参与。",
        ["input.mouseDrag.endX.label"] = "终点 X",
        ["input.mouseDrag.endX.hint"] = "拖拽到哪一列结束，和起点一样量，单位是像素，默认 0。"
            + "「框选区域」填的是拖出来的那个矩形的右下角。",
        ["input.mouseDrag.endY.label"] = "终点 Y",
        ["input.mouseDrag.endY.hint"] = "拖拽到哪一行结束，和起点一样量，单位是像素，默认 0。",
        ["input.mouseDrag.endPlace.label"] = "终点",
        ["input.mouseDrag.endPlace.hint"] = "一条说明终点的记录：命中、窗口、元素都带着 x、y，取的是那块矩形的中心，单位是屏幕像素。填了记录，终点两格数字不参与。",
        ["input.mouseDrag.button.label"] = "按键",
        ["input.mouseDrag.button.hint"] = MouseButtonHint,
        ["input.mouseDrag.durationMs.label"] = "用时",
        ["input.mouseDrag.durationMs.hint"] = "整个拖拽用多久，单位是毫秒，默认 300；从起点走到终点就是在这段时间"
            + "里走完的。",
        ["input.mouseDrag.settleMs.label"] = "到终点先停",
        ["input.mouseDrag.settleMs.hint"] =
            "拖到终点后、松开鼠标键之前先按住不动这么多毫秒，默认 100；填 0 表示一到就松。要拖进格子里的"
            + "对象；只有指针在格子上停留过才会被放入；到达后立即松开会被视为从上方滑过。",
        ["input.mouseDrag.dragSteps.label"] = "移动步数",
        ["input.mouseDrag.dragSteps.hint"] = "拖拽过程中发出的中间移动事件数量，从 1 起，默认 20。步数越多，指针"
            + "走出的路径画得越细。",
        ["input.mouseDrag.style.label"] = "移动方式",
        ["input.mouseDrag.style.hint"] = "拖拽过程中指针怎么走，默认直线。弧线：绕开直线走一条曲线。模拟人手：在"
            + "弧线上再加一点抖动，两头慢中间快。",
        ["input.mouseDrag.style.option.direct"] = "直线",
        ["input.mouseDrag.style.option.smooth"] = "弧线",
        ["input.mouseDrag.style.option.human"] = "模拟人手",

        ["gamepad.connect.name"] = "连接虚拟手柄",
        ["gamepad.connect.desc"] = "在本机接上一只虚拟手柄（Xbox 360），后面的按键、摇杆、扳机步骤本来就会"
            + "自己把它接上；这一步用于「游戏只在启动时认一次手柄」的场合。和虚拟键盘一样属于驱动级"
            + "输入，需要 usbip-win2 驱动。",

        ["gamepad.button.name"] = "手柄按键",
        ["gamepad.button.desc"] = "按下虚拟手柄上的一个按键、按住不放，或者松开。",
        ["gamepad.button.button.label"] = "按键",
        ["gamepad.button.button.hint"] = "要按的键，名字和手柄上印的一致，默认 A 键。",
        ["gamepad.button.button.option.a"] = "A 键",
        ["gamepad.button.button.option.b"] = "B 键",
        ["gamepad.button.button.option.x"] = "X 键",
        ["gamepad.button.button.option.y"] = "Y 键",
        ["gamepad.button.button.option.lb"] = "LB",
        ["gamepad.button.button.option.rb"] = "RB",
        ["gamepad.button.button.option.lt"] = "LT",
        ["gamepad.button.button.option.rt"] = "RT",
        ["gamepad.button.button.option.ls"] = "LS",
        ["gamepad.button.button.option.rs"] = "RS",
        ["gamepad.button.button.option.up"] = "方向键上",
        ["gamepad.button.button.option.down"] = "方向键下",
        ["gamepad.button.button.option.left"] = "方向键左",
        ["gamepad.button.button.option.right"] = "方向键右",
        ["gamepad.button.button.option.start"] = "Start",
        ["gamepad.button.button.option.back"] = "Back",
        ["gamepad.button.button.option.guide"] = "Guide",
        ["gamepad.button.buttonMode.label"] = "动作",
        ["gamepad.button.buttonMode.hint"] = "这一步对这个键做什么，默认点按。点按＝按下再松开；按住与松开用于要跨步骤"
            + "保持按下的键。",
        ["gamepad.button.buttonMode.option.tap"] = "点按",
        ["gamepad.button.buttonMode.option.down"] = "按住",
        ["gamepad.button.buttonMode.option.up"] = "松开",
        ["gamepad.button.holdMs.label"] = "按住时长",
        ["gamepad.button.holdMs.hint"] = "点按时按键保持按下多久，单位是毫秒，默认 50；按住与松开两种动作不用"
            + "它。",
        ["gamepad.button.repeat.label"] = "连按次数",
        ["gamepad.button.repeat.hint"] = "点按几下，从 1 起，默认 1；两次之间停多久由「连按间隔」说。",
        ["gamepad.button.intervalMs.label"] = "间隔",
        ["gamepad.button.intervalMs.hint"] = "两次之间停多久，单位是毫秒，默认 100。",

        ["gamepad.stick.name"] = "手柄摇杆",
        ["gamepad.stick.desc"] = "把虚拟手柄的一根摇杆拨开，写的是偏离中心百分之多少。",
        ["gamepad.stick.stick.label"] = "摇杆",
        ["gamepad.stick.stick.hint"] = "推哪一根摇杆，默认左摇杆。",
        ["gamepad.stick.stick.option.left"] = "左摇杆",
        ["gamepad.stick.stick.option.right"] = "右摇杆",
        ["gamepad.stick.x.label"] = "X",
        ["gamepad.stick.x.hint"] = "左右拨多少，用偏离中心的百分数写，范围 -100 到 100，默认 0：100 是最右，"
            + "-100 是最左。",
        ["gamepad.stick.y.label"] = "Y",
        ["gamepad.stick.y.hint"] = "上下拨多少，用偏离中心的百分数写，范围 -100 到 100，默认 0：100 是最上，"
            + "-100 是最下。",

        ["gamepad.trigger.name"] = "手柄扳机",
        ["gamepad.trigger.desc"] = "扣下虚拟手柄的一个扳机，或者松开。",
        ["gamepad.trigger.trigger.label"] = "扳机",
        ["gamepad.trigger.trigger.hint"] = "扣哪一个扳机，默认左扳机。",
        ["gamepad.trigger.trigger.option.left"] = "左扳机 (LT)",
        ["gamepad.trigger.trigger.option.right"] = "右扳机 (RT)",
        ["gamepad.trigger.amount.label"] = "扣下程度",
        ["gamepad.trigger.amount.hint"] = "扣下多少，用百分数写，范围 0 到 100，默认 100，即扣到底；松开扳机填 0。",

        ["gamepad.release.name"] = "松开手柄",
        ["gamepad.release.desc"] = "松开虚拟手柄上所有按键、摇杆和扳机。一次运行结束时本来就会自动松开，"
            + "这一步用于工作流中途想主动交还手柄。",

        // 输入方式与后台输入的目标窗口，14 个输入动作共用一组文案。
        ["input.keyPress.inputMode.label"] = "输入方式",
        ["input.keyPress.inputMode.hint"] = InputModeHint,
        ["input.keyPress.inputMode.option.foreground"] = "前台",
        ["input.keyPress.inputMode.option.background"] = "后台消息",
        ["input.keyPress.inputMode.option.driver"] = "驱动级",

        ["input.keySequence.inputMode.label"] = "输入方式",
        ["input.keySequence.inputMode.hint"] = InputModeHint,
        ["input.keySequence.inputMode.option.foreground"] = "前台",
        ["input.keySequence.inputMode.option.background"] = "后台消息",
        ["input.keySequence.inputMode.option.driver"] = "驱动级",

        ["input.keyDown.inputMode.label"] = "输入方式",
        ["input.keyDown.inputMode.hint"] = InputModeHint,
        ["input.keyDown.inputMode.option.foreground"] = "前台",
        ["input.keyDown.inputMode.option.background"] = "后台消息",
        ["input.keyDown.inputMode.option.driver"] = "驱动级",

        ["input.keyUp.inputMode.label"] = "输入方式",
        ["input.keyUp.inputMode.hint"] = InputModeHint,
        ["input.keyUp.inputMode.option.foreground"] = "前台",
        ["input.keyUp.inputMode.option.background"] = "后台消息",
        ["input.keyUp.inputMode.option.driver"] = "驱动级",

        ["input.hotkey.inputMode.label"] = "输入方式",
        ["input.hotkey.inputMode.hint"] = InputModeHint,
        ["input.hotkey.inputMode.option.foreground"] = "前台",
        ["input.hotkey.inputMode.option.background"] = "后台消息",
        ["input.hotkey.inputMode.option.driver"] = "驱动级",

        ["input.typeText.inputMode.label"] = "输入方式",
        ["input.typeText.inputMode.hint"] = InputModeHint,
        ["input.typeText.inputMode.option.foreground"] = "前台",
        ["input.typeText.inputMode.option.background"] = "后台消息",
        ["input.typeText.inputMode.option.driver"] = "驱动级",

        ["input.mouseMove.inputMode.label"] = "输入方式",
        ["input.mouseMove.inputMode.hint"] = InputModeHint
            + "后台方式下屏幕上的鼠标不会移动，只是让窗口以为鼠标到了那里。",
        ["input.mouseMove.inputMode.option.foreground"] = "前台",
        ["input.mouseMove.inputMode.option.background"] = "后台消息",
        ["input.mouseMove.inputMode.option.driver"] = "驱动级",

        ["input.mouseMoveRelative.inputMode.label"] = "输入方式",
        ["input.mouseMoveRelative.inputMode.hint"] = InputModeHint
            + "后台方式下屏幕上的鼠标不会移动，只是让窗口以为鼠标到了那里。这一步不能用后台消息："
            + "相对移动问的是指针现在在哪儿，而这一档从来没让指针动过。改用前台或驱动级，或者用"
            + "「鼠标移动到」把位置按绝对坐标写全。",
        ["input.mouseMoveRelative.inputMode.option.foreground"] = "前台",
        ["input.mouseMoveRelative.inputMode.option.driver"] = "驱动级",

        ["input.mouseClick.inputMode.label"] = "输入方式",
        ["input.mouseClick.inputMode.hint"] = InputModeHint,
        ["input.mouseClick.inputMode.option.foreground"] = "前台",
        ["input.mouseClick.inputMode.option.background"] = "后台消息",
        ["input.mouseClick.inputMode.option.driver"] = "驱动级",

        ["input.mouseDoubleClick.inputMode.label"] = "输入方式",
        ["input.mouseDoubleClick.inputMode.hint"] = InputModeHint,
        ["input.mouseDoubleClick.inputMode.option.foreground"] = "前台",
        ["input.mouseDoubleClick.inputMode.option.background"] = "后台消息",
        ["input.mouseDoubleClick.inputMode.option.driver"] = "驱动级",

        ["input.mouseDown.inputMode.label"] = "输入方式",
        ["input.mouseDown.inputMode.hint"] = InputModeHint,
        ["input.mouseDown.inputMode.option.foreground"] = "前台",
        ["input.mouseDown.inputMode.option.background"] = "后台消息",
        ["input.mouseDown.inputMode.option.driver"] = "驱动级",

        ["input.mouseUp.inputMode.label"] = "输入方式",
        ["input.mouseUp.inputMode.hint"] = InputModeHint,
        ["input.mouseUp.inputMode.option.foreground"] = "前台",
        ["input.mouseUp.inputMode.option.background"] = "后台消息",
        ["input.mouseUp.inputMode.option.driver"] = "驱动级",

        ["input.mouseScroll.inputMode.label"] = "输入方式",
        ["input.mouseScroll.inputMode.hint"] = InputModeHint,
        ["input.mouseScroll.inputMode.option.foreground"] = "前台",
        ["input.mouseScroll.inputMode.option.background"] = "后台消息",
        ["input.mouseScroll.inputMode.option.driver"] = "驱动级",

        ["input.mouseDrag.inputMode.label"] = "输入方式",
        ["input.mouseDrag.inputMode.hint"] = InputModeHint,
        ["input.mouseDrag.inputMode.option.foreground"] = "前台",
        ["input.mouseDrag.inputMode.option.background"] = "后台消息",
        ["input.mouseDrag.inputMode.option.driver"] = "驱动级",

        // 识别方式：所有带坐标或矩形的动作共用一组文案。







        ["vision.capture.anchorMode.label"] = "识别方式",
        ["vision.capture.anchorMode.hint"] = AnchorModeHint,
        ["vision.capture.anchorMode.option.screen"] = "屏幕",
        ["vision.capture.anchorMode.option.window"] = "窗口",

        ["vision.findImage.anchorMode.label"] = "识别方式",
        ["vision.findImage.anchorMode.hint"] = AnchorModeHint,
        ["vision.findImage.anchorMode.option.screen"] = "屏幕",
        ["vision.findImage.anchorMode.option.window"] = "窗口",

        ["vision.getPixel.anchorMode.label"] = "识别方式",
        ["vision.getPixel.anchorMode.hint"] = AnchorModeHint,
        ["vision.getPixel.anchorMode.option.screen"] = "屏幕",
        ["vision.getPixel.anchorMode.option.window"] = "窗口",

        ["vision.waitColor.anchorMode.label"] = "识别方式",
        ["vision.waitColor.anchorMode.hint"] = AnchorModeHint,
        ["vision.waitColor.anchorMode.option.screen"] = "屏幕",
        ["vision.waitColor.anchorMode.option.window"] = "窗口",

        ["ocr.recognize.anchorMode.label"] = "识别方式",
        ["ocr.recognize.anchorMode.hint"] = AnchorModeHint,
        ["ocr.recognize.anchorMode.option.screen"] = "屏幕",
        ["ocr.recognize.anchorMode.option.window"] = "窗口",

        ["ocr.findText.anchorMode.label"] = "识别方式",
        ["ocr.findText.anchorMode.hint"] = AnchorModeHint,
        ["ocr.findText.anchorMode.option.screen"] = "屏幕",
        ["ocr.findText.anchorMode.option.window"] = "窗口",

        ["vision.findImage.detectAlgorithm.label"] = "识别算法",
        ["vision.findImage.detectAlgorithm.hint"] = MatchAlgorithmHint,
        ["vision.findImage.detectAlgorithm.option.normed"] = "归一化相关",
        ["vision.findImage.detectAlgorithm.option.correlated"] = "相关",
        ["vision.findImage.detectAlgorithm.option.difference"] = "逐像素",
        ["vision.findImage.detectAlgorithm.option.feature"] = "特征比对",
        ["vision.findImage.transparentColors.label"] = "透明色",
        ["vision.findImage.transparentColors.hint"] = TransparentColoursHint,
        ["vision.findImage.autoTransparent.label"] = "自动识别透明色",
        ["vision.findImage.autoTransparent.hint"] = AutoTransparentHint,
        ["vision.findImage.tolerance.label"] = "容差 %",
        ["vision.findImage.tolerance.hint"] = TransparentToleranceHint,
        ["vision.findImage.minFeatures.label"] = "最少特征对数",
        ["vision.findImage.minFeatures.hint"] = MinFeaturesHint,
        ["vision.findImage.orderBy.label"] = "命中排序",
        ["vision.findImage.orderBy.hint"] = MatchOrderHint,
        ["vision.findImage.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.findImage.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.findImage.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.findImage.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.findImage.orderBy.option.combined"] = "综合评分",
        ["vision.findImage.orderBy.option.near"] = "离指定点最近",
        ["vision.findImage.orderBy.option.centre"] = "离画面中心最近",
        ["vision.findImage.orderBy.option.random"] = "随机",
        ["vision.findImage.nearX.label"] = "指定点 X",
        ["vision.findImage.nearX.hint"] = NearPointHint,
        ["vision.findImage.nearY.label"] = "指定点 Y",
        ["vision.findImage.nearY.hint"] = NearPointHint,
        ["vision.findImage.matchIndex.label"] = "第几个命中",
        ["vision.findImage.matchIndex.hint"] = MatchIndexHint,
        ["vision.findImage.return.match.label"] = HitRecordLabel,
        ["vision.findImage.return.match.hint"] = HitRecordHintImage,
        ["vision.findImage.return.found.label"] = "是否找到",
        ["vision.findImage.return.found.hint"] = "找到时真，没找到时为假；没找到不让这一步失败。",
        ["vision.findImage.return.every.label"] = EveryHitLabel,
        ["vision.findImage.return.every.hint"] = EveryHitHint,
        ["vision.findImage.imageSet.label"] = "认哪一张",
        ["vision.findImage.imageSet.hint"] = ImageSetHint,
        ["vision.findImage.imageSet.option.first"] = "认出的第一张",
        ["vision.findImage.imageSet.option.best"] = "最像的那一张",
        ["vision.findImage.imageSet.option.every"] = "每一张都要",

        ["vision.waitImage.detectAlgorithm.label"] = "识别算法",
        ["vision.waitImage.detectAlgorithm.hint"] = MatchAlgorithmHint,
        ["vision.waitImage.detectAlgorithm.option.normed"] = "归一化相关",
        ["vision.waitImage.detectAlgorithm.option.correlated"] = "相关",
        ["vision.waitImage.detectAlgorithm.option.difference"] = "逐像素",
        ["vision.waitImage.detectAlgorithm.option.feature"] = "特征比对",
        ["vision.waitImage.transparentColors.label"] = "透明色",
        ["vision.waitImage.transparentColors.hint"] = TransparentColoursHint,
        ["vision.waitImage.autoTransparent.label"] = "自动识别透明色",
        ["vision.waitImage.autoTransparent.hint"] = AutoTransparentHint,
        ["vision.waitImage.tolerance.label"] = "容差 %",
        ["vision.waitImage.tolerance.hint"] = TransparentToleranceHint,
        ["vision.waitImage.minFeatures.label"] = "最少特征对数",
        ["vision.waitImage.minFeatures.hint"] = MinFeaturesHint,
        ["vision.waitImage.orderBy.label"] = "命中排序",
        ["vision.waitImage.orderBy.hint"] = MatchOrderHint,
        ["vision.waitImage.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.waitImage.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.waitImage.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.waitImage.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.waitImage.orderBy.option.combined"] = "综合评分",
        ["vision.waitImage.orderBy.option.near"] = "离指定点最近",
        ["vision.waitImage.orderBy.option.centre"] = "离画面中心最近",
        ["vision.waitImage.orderBy.option.random"] = "随机",
        ["vision.waitImage.nearX.label"] = "指定点 X",
        ["vision.waitImage.nearX.hint"] = NearPointHint,
        ["vision.waitImage.nearY.label"] = "指定点 Y",
        ["vision.waitImage.nearY.hint"] = NearPointHint,
        ["vision.waitImage.region.label"] = "搜索区域",
        ["vision.waitImage.region.hint"] = RegionHintText,
        ["vision.waitImage.matchIndex.label"] = "第几个命中",
        ["vision.waitImage.matchIndex.hint"] = MatchIndexHint,
        ["vision.waitImage.imageSet.label"] = "认哪一张",
        ["vision.waitImage.imageSet.hint"] = ImageSetHint,
        ["vision.waitImage.imageSet.option.first"] = "认出的第一张",
        ["vision.waitImage.imageSet.option.best"] = "最像的那一张",
        ["vision.waitImage.imageSet.option.every"] = "每一张都要",
        ["vision.waitImage.anchorMode.label"] = "识别方式",
        ["vision.waitImage.anchorMode.hint"] = AnchorModeHint,
        ["vision.waitImage.anchorMode.option.screen"] = "屏幕",
        ["vision.waitImage.anchorMode.option.window"] = "窗口",

        ["vision.clickImage.region.label"] = "搜索区域",
        ["vision.clickImage.region.hint"] = RegionHintText,
        ["vision.clickImage.detectAlgorithm.label"] = "识别算法",
        ["vision.clickImage.detectAlgorithm.hint"] = MatchAlgorithmHint,
        ["vision.clickImage.detectAlgorithm.option.normed"] = "归一化相关",
        ["vision.clickImage.detectAlgorithm.option.correlated"] = "相关",
        ["vision.clickImage.detectAlgorithm.option.difference"] = "逐像素",
        ["vision.clickImage.detectAlgorithm.option.feature"] = "特征比对",
        ["vision.clickImage.transparentColors.label"] = "透明色",
        ["vision.clickImage.transparentColors.hint"] = TransparentColoursHint,
        ["vision.clickImage.autoTransparent.label"] = "自动识别透明色",
        ["vision.clickImage.autoTransparent.hint"] = AutoTransparentHint,
        ["vision.clickImage.tolerance.label"] = "容差 %",
        ["vision.clickImage.tolerance.hint"] = TransparentToleranceHint,
        ["vision.clickImage.minFeatures.label"] = "最少特征对数",
        ["vision.clickImage.minFeatures.hint"] = MinFeaturesHint,
        ["vision.clickImage.orderBy.label"] = "命中排序",
        ["vision.clickImage.orderBy.hint"] = MatchOrderHint,
        ["vision.clickImage.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.clickImage.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.clickImage.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.clickImage.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.clickImage.orderBy.option.combined"] = "综合评分",
        ["vision.clickImage.orderBy.option.near"] = "离指定点最近",
        ["vision.clickImage.orderBy.option.centre"] = "离画面中心最近",
        ["vision.clickImage.orderBy.option.random"] = "随机",
        ["vision.clickImage.nearX.label"] = "指定点 X",
        ["vision.clickImage.nearX.hint"] = NearPointHint,
        ["vision.clickImage.nearY.label"] = "指定点 Y",
        ["vision.clickImage.nearY.hint"] = NearPointHint,
        ["vision.clickImage.matchIndex.label"] = "第几个命中",
        ["vision.clickImage.matchIndex.hint"] = MatchIndexHint,
        ["vision.clickImage.imageSet.label"] = "认哪一张",
        ["vision.clickImage.imageSet.hint"] = ImageSetHint,
        ["vision.clickImage.imageSet.option.first"] = "认出的第一张",
        ["vision.clickImage.imageSet.option.best"] = "最像的那一张",
        ["vision.clickImage.imageSet.option.every"] = "每一张都要",
        ["vision.clickImage.anchorMode.label"] = "识别方式",
        ["vision.clickImage.anchorMode.hint"] = AnchorModeHint,
        ["vision.clickImage.anchorMode.option.screen"] = "屏幕",
        ["vision.clickImage.anchorMode.option.window"] = "窗口",

        ["vision.clickColor.name"] = "点击颜色",
        ["vision.clickColor.desc"] =
            "在搜索区域里找这个颜色，找到就点它，最多等到步骤设置里的「超时」；到点这一步算失败。",
        ["vision.clickColor.anchorMode.label"] = "识别方式",
        ["vision.clickColor.anchorMode.hint"] = AnchorModeHint,
        ["vision.clickColor.anchorMode.option.screen"] = "屏幕",
        ["vision.clickColor.anchorMode.option.window"] = "窗口",
        ["vision.clickColor.window.label"] = "窗口",
        ["vision.clickColor.window.hint"] =
            "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.clickColor.region.label"] = "搜索区域",
        ["vision.clickColor.region.hint"] = RegionHintText,
        ["vision.clickColor.color.label"] = "颜色",
        ["vision.clickColor.color.hint"] = "要找的颜色，默认 #000000。",
        ["vision.clickColor.tolerance.label"] = "容差 %",
        ["vision.clickColor.tolerance.hint"] =
            "允许的颜色偏差，0–100（百分比），默认 5。5% 相当于每个通道各自可以偏离约 13 级（满值 255）。",
        ["vision.clickColor.minCoverage.label"] = "至少占比 %",
        ["vision.clickColor.minCoverage.hint"] =
            "搜索区域里至少要有这么多比例是这个颜色才点下去，0–100（百分比），默认 0，即一找到就点。"
            + "调高它用来点那种“整块亮起来才算数”的东西，例如只有能按时才会亮的按钮；"
            + "占比按整个搜索区域算，多行区域合起来算一个。",
        ["vision.clickColor.button.label"] = "按键",
        ["vision.clickColor.button.hint"] = MouseButtonHint,
        ["vision.clickColor.button.option.left"] = "左键",
        ["vision.clickColor.button.option.right"] = "右键",
        ["vision.clickColor.button.option.middle"] = "中键",
        ["vision.clickColor.button.option.back"] = "后退键",
        ["vision.clickColor.button.option.forward"] = "前进键",
        ["vision.clickColor.offsetX.label"] = "横向偏移",
        ["vision.clickColor.offsetX.hint"] =
            "点击位置在命中位置中心基础上水平偏移的像素数，默认 0，即点在中心。",
        ["vision.clickColor.offsetY.label"] = "纵向偏移",
        ["vision.clickColor.offsetY.hint"] =
            "点击位置在命中位置中心基础上垂直偏移的像素数，正数向下，默认 0，即点在中心。",
        ["vision.clickColor.variance.label"] = "落点随机范围",
        ["vision.clickColor.variance.hint"] =
            "落点与命中位置最多相差多少个像素，默认 0，即正好点在那个点上。填了数就在这个范围内"
            + "随机取一点，连着点两次不会落在同一个像素上。宽按钮上用它避免看起来像机器点的；"
            + "数字要小到整个范围仍落在被点的对象内部。",
        ["vision.clickColor.orderBy.label"] = "命中排序",
        ["vision.clickColor.orderBy.hint"] = MatchOrderColourHint,
        ["vision.clickColor.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.clickColor.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.clickColor.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.clickColor.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.clickColor.matchIndex.label"] = "第几个命中",
        ["vision.clickColor.matchIndex.hint"] = MatchIndexHint,
        ["vision.clickColor.returns.label"] = "要留下的结果",
        ["vision.clickColor.returns.hint"] = ReturnsHintText,
        ["vision.clickColor.return.match.label"] = HitRecordLabel,
        ["vision.clickColor.return.match.hint"] = HitRecordHintColour,
        ["vision.clickColor.return.every.label"] = EveryHitLabel,
        ["vision.clickColor.return.every.hint"] = EveryHitHint,
        ["vision.clickColor.return.window.label"] = "来源窗口",
        ["vision.clickColor.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.clickColor.return.method.label"] = "取画面方式",
        ["vision.clickColor.return.method.hint"] =
            "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.clickColor.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.clickColor.return.screenPoint.hint"] =
            "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.clickColor.return.windowPoint.label"] = "窗口坐标点",
        ["vision.clickColor.return.windowPoint.hint"] =
            "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",

        ["vision.findColor.name"] = "找色",
        ["vision.findColor.desc"] = "在搜索区域里找这个颜色，找到就交出它的坐标；要看一个像素是不是某个颜色，用「比色」。",
        ["vision.findColor.color.label"] = "颜色",
        ["vision.findColor.color.hint"] = "要找的颜色，默认 #000000。",
        ["vision.findColor.tolerance.label"] = "容差 %",
        ["vision.findColor.tolerance.hint"] = "允许的颜色偏差，0–100（百分比），默认 5。",
        ["vision.findColor.missingIsFailure.label"] = "没找到就算失败",
        ["vision.findColor.missingIsFailure.hint"] =
            "默认关着：没找到是一个结果，found 为假，这一步照常成功，交给下一步判断。"
            + "打开后没找到会抛出 Run.ColourNotFound，再按「执行与容错 › 失败时」处理。"
            + "只在确定必须命中时打开；可能会落空的一步，用条件分支更清楚。",
        ["vision.findColor.minCoverage.label"] = "至少占比 %",
        ["vision.findColor.minCoverage.hint"] =
            "搜索区域里至少有多少比例是那个颜色才算找到，0–100（百分比），默认 0，即不看占比。"
            + "血条涨到一半、按钮亮起来、仪表过了刻度这类判断用它，而不是看颜色在哪一点上；"
            + "占比按整个搜索区域算，多行区域合起来算一个。算占比要把整块区域走一遍，"
            + "没问占比的步骤不会因此变慢。",
        ["vision.findColor.matchIndex.label"] = "第几个命中",
        ["vision.findColor.matchIndex.hint"] = MatchIndexHint,
        ["vision.findColor.orderBy.label"] = "命中排序",
        ["vision.findColor.orderBy.hint"] = MatchOrderColourHint,
        ["vision.findColor.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.findColor.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.findColor.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.findColor.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.findColor.return.match.label"] = HitRecordLabel,
        ["vision.findColor.return.match.hint"] = HitRecordHintColour,
        ["vision.findColor.return.found.label"] = "是否找到",
        ["vision.findColor.return.found.hint"] = "找到时真，没找到时为假；占比不到下限也算没找到。",
        ["vision.findColor.return.every.label"] = EveryHitLabel,
        ["vision.findColor.return.every.hint"] = EveryHitHint,
        ["vision.findColor.region.label"] = "搜索区域",
        ["vision.findColor.region.hint"] = RegionHintText,
        ["vision.findColor.anchorMode.label"] = "识别方式",
        ["vision.findColor.anchorMode.hint"] = AnchorModeHint,
        ["vision.findColor.anchorMode.option.screen"] = "屏幕",
        ["vision.findColor.anchorMode.option.window"] = "窗口",

        ["vision.findColors.name"] = "多点找色",
        ["vision.findColors.desc"] = "找一个颜色，并要求它周围指定的位置上也各有指定的颜色。",
        ["vision.findColors.color.label"] = "基准色",
        ["vision.findColors.color.hint"] =
            "图案中间的那个颜色，默认 #000000。交回的位置就是它，其他颜色也都从它这里数。",
        ["vision.findColors.points.label"] = "周围要对的颜色",
        ["vision.findColors.missingIsFailure.label"] = "没找到就算失败",
        ["vision.findColors.missingIsFailure.hint"] =
            "默认关着：没找到是一个结果，found 为假，这一步照常成功，交给下一步判断。"
            + "打开后没找到会抛出 Run.ColourNotFound，再按「执行与容错 › 失败时」处理。"
            + "只在确定必须命中时打开；可能会落空的一步，用条件分支更清楚。",
        ["vision.findColors.points.hint"] =
            "一处一行：相对基准色往右多少、往下多少、那里必须是什么颜色，偏移可以是负数。"
            + "同一个位置会有好几种颜色时，用竖线把它们分开写在同一格里（例如 #E04A3F|#B03A33），"
            + "命中其中任意一个都算；勾上「必须不是」，这一处就不能是这些颜色，用来写「这里应该是空的」。"
            + "最后一格是这一处自己的容差，留空就用上面「容差」那一格：锚点要严、周围放宽是常见调法。"
            + "每一格都能写算式或变量，整块图案因此能跟着另一步算出来的数一起挪。"
            + "每一处都要在写的位置上，整个图案还必须落在搜索区域里面：贴着区域边缘、"
            + "有一半在区域外的图案不算找到。",
        ["vision.findColors.tolerance.label"] = "容差 %",
        ["vision.findColors.tolerance.hint"] =
            "基准色允许的颜色偏差，0–100（百分比），默认 5；下面每一处没填自己的容差时也用这一格。",
        ["vision.findColors.region.label"] = "搜索区域",
        ["vision.findColors.region.hint"] = RegionHintText,
        ["vision.findColors.orderBy.label"] = "命中排序",
        ["vision.findColors.orderBy.hint"] = MatchOrderColourHint,
        ["vision.findColors.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.findColors.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.findColors.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.findColors.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.findColors.matchIndex.label"] = "第几个命中",
        ["vision.findColors.matchIndex.hint"] = MatchIndexHint,
        ["vision.findColors.return.match.label"] = HitRecordLabel,
        ["vision.findColors.return.match.hint"] = HitRecordHintColour,
        ["vision.findColors.return.found.label"] = "是否找到",
        ["vision.findColors.return.found.hint"] = "找到时真，没找到时为假；没找到不让这一步失败。",
        ["vision.findColors.return.every.label"] = EveryHitLabel,
        ["vision.findColors.return.every.hint"] = EveryHitHint,
        ["vision.findColors.anchorMode.label"] = "识别方式",
        ["vision.findColors.anchorMode.hint"] = AnchorModeHint,
        ["vision.findColors.anchorMode.option.screen"] = "屏幕",
        ["vision.findColors.anchorMode.option.window"] = "窗口",
        ["vision.findColors.returns.label"] = "要留下的结果",
        ["vision.findColors.returns.hint"] =
            "勾上这一步要留下的结果：每一项各自成为一个变量，后面的步骤按名字取用。"
            + "一个都不勾也可以，这一步就不留下任何结果。",

        ["vision.detect.name"] = "检测物体",
        ["vision.detect.desc"] =
            "在屏幕的一块区域里，用 YOLOv8 或 YOLO11 的 ONNX 检测模型找它认识的物体。",
        ["vision.detect.model.label"] = "模型文件",
        ["vision.detect.model.hint"] = DetectModelHint,
        ["vision.detect.labelFile.label"] = "标签文件",
        ["vision.detect.labelFile.hint"] = DetectLabelFileHint,
        ["vision.detect.labels.label"] = "要认的类",
        ["vision.detect.labels.hint"] = DetectLabelsHint,
        ["vision.detect.region.label"] = "检测范围",
        ["vision.detect.region.hint"] = DetectRegionHint,
        ["vision.detect.confidence.label"] = "置信度（%）",
        ["vision.detect.confidence.hint"] = DetectConfidenceHint,
        ["vision.detect.inputSize.label"] = "模型输入尺寸",
        ["vision.detect.inputSize.hint"] = DetectInputSizeHint,
        ["vision.detect.iou.label"] = "允许重叠 %",
        ["vision.detect.iou.hint"] = DetectOverlapHint,
        ["vision.detect.orderBy.label"] = "命中排序",
        ["vision.detect.orderBy.hint"] = MatchOrderDetectHint,
        ["vision.detect.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.detect.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.detect.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.detect.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.detect.orderBy.option.combined"] = "综合评分",
        ["vision.detect.orderBy.option.near"] = "离指定点最近",
        ["vision.detect.orderBy.option.centre"] = "离画面中心最近",
        ["vision.detect.orderBy.option.random"] = "随机",
        ["vision.detect.nearX.label"] = "指定点 X",
        ["vision.detect.nearX.hint"] = NearPointHint,
        ["vision.detect.nearY.label"] = "指定点 Y",
        ["vision.detect.nearY.hint"] = NearPointHint,
        ["vision.detect.scoreWeight.label"] = "分数权重 %",
        ["vision.detect.scoreWeight.hint"] = ScoreWeightHint,
        ["vision.detect.matchIndex.label"] = "第几个命中",
        ["vision.detect.matchIndex.hint"] = MatchIndexHint,
        ["vision.detect.anchorMode.label"] = "识别方式",
        ["vision.detect.anchorMode.hint"] = AnchorModeHint,
        ["vision.detect.anchorMode.option.screen"] = "屏幕",
        ["vision.detect.anchorMode.option.window"] = "窗口",
        ["vision.detect.return.match.label"] = HitRecordLabel,
        ["vision.detect.return.match.hint"] = HitRecordHintDetect,
        ["vision.detect.return.found.label"] = "是否找到",
        ["vision.detect.return.found.hint"] = "找到时真，没找到时为假；没找到不让这一步失败。",
        ["vision.detect.return.every.label"] = EveryHitLabel,
        ["vision.detect.return.every.hint"] = EveryHitHint,
        ["vision.detect.returns.label"] = "要留下的结果",
        ["vision.detect.returns.hint"] = ReturnsHintText,

        ["vision.waitDetect.name"] = "等待检测到物体",
        ["vision.waitDetect.desc"] =
            "等到 YOLOv8 或 YOLO11 的 ONNX 检测模型在屏幕的一块区域里识别到对象为止，最多等到步骤设置里的「超时」；"
            + "到点这一步算失败。",
        ["vision.waitDetect.model.label"] = "模型文件",
        ["vision.waitDetect.model.hint"] = DetectModelHint,
        ["vision.waitDetect.labelFile.label"] = "标签文件",
        ["vision.waitDetect.labelFile.hint"] = DetectLabelFileHint,
        ["vision.waitDetect.labels.label"] = "要认的类",
        ["vision.waitDetect.labels.hint"] = DetectLabelsHint,
        ["vision.waitDetect.region.label"] = "检测范围",
        ["vision.waitDetect.region.hint"] = DetectRegionHint,
        ["vision.waitDetect.confidence.label"] = "置信度（%）",
        ["vision.waitDetect.confidence.hint"] = DetectConfidenceHint,
        ["vision.waitDetect.inputSize.label"] = "模型输入尺寸",
        ["vision.waitDetect.inputSize.hint"] = DetectInputSizeHint,
        ["vision.waitDetect.iou.label"] = "允许重叠 %",
        ["vision.waitDetect.iou.hint"] = DetectOverlapHint,
        ["vision.waitDetect.orderBy.label"] = "命中排序",
        ["vision.waitDetect.orderBy.hint"] = MatchOrderDetectHint,
        ["vision.waitDetect.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.waitDetect.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.waitDetect.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.waitDetect.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.waitDetect.orderBy.option.combined"] = "综合评分",
        ["vision.waitDetect.orderBy.option.near"] = "离指定点最近",
        ["vision.waitDetect.orderBy.option.centre"] = "离画面中心最近",
        ["vision.waitDetect.orderBy.option.random"] = "随机",
        ["vision.waitDetect.nearX.label"] = "指定点 X",
        ["vision.waitDetect.nearX.hint"] = NearPointHint,
        ["vision.waitDetect.nearY.label"] = "指定点 Y",
        ["vision.waitDetect.nearY.hint"] = NearPointHint,
        ["vision.waitDetect.scoreWeight.label"] = "分数权重 %",
        ["vision.waitDetect.scoreWeight.hint"] = ScoreWeightHint,
        ["vision.waitDetect.matchIndex.label"] = "第几个命中",
        ["vision.waitDetect.matchIndex.hint"] = MatchIndexHint,
        ["vision.waitDetect.anchorMode.label"] = "识别方式",
        ["vision.waitDetect.anchorMode.hint"] = AnchorModeHint,
        ["vision.waitDetect.anchorMode.option.screen"] = "屏幕",
        ["vision.waitDetect.anchorMode.option.window"] = "窗口",
        ["vision.waitDetect.return.match.label"] = HitRecordLabel,
        ["vision.waitDetect.return.match.hint"] = HitRecordHintDetect,
        ["vision.waitDetect.return.every.label"] = EveryHitLabel,
        ["vision.waitDetect.return.every.hint"] = EveryHitHint,
        ["vision.waitDetect.returns.label"] = "要留下的结果",
        ["vision.waitDetect.returns.hint"] = ReturnsHintText,

        ["vision.clickDetect.name"] = "点击检测到的物体",
        ["vision.clickDetect.desc"] =
            "用 YOLOv8 或 YOLO11 的 ONNX 检测模型在屏幕的一块区域里找到物体并点击它，点在框中心加上偏移的位置；"
            + "最多等到步骤设置里的「超时」，到点这一步算失败。",
        ["vision.clickDetect.model.label"] = "模型文件",
        ["vision.clickDetect.model.hint"] = DetectModelHint,
        ["vision.clickDetect.labelFile.label"] = "标签文件",
        ["vision.clickDetect.labelFile.hint"] = DetectLabelFileHint,
        ["vision.clickDetect.labels.label"] = "要认的类",
        ["vision.clickDetect.labels.hint"] = DetectLabelsHint,
        ["vision.clickDetect.region.label"] = "检测范围",
        ["vision.clickDetect.region.hint"] = DetectRegionHint,
        ["vision.clickDetect.confidence.label"] = "置信度（%）",
        ["vision.clickDetect.confidence.hint"] = DetectConfidenceHint,
        ["vision.clickDetect.inputSize.label"] = "模型输入尺寸",
        ["vision.clickDetect.inputSize.hint"] = DetectInputSizeHint,
        ["vision.clickDetect.iou.label"] = "允许重叠 %",
        ["vision.clickDetect.iou.hint"] = DetectOverlapHint,
        ["vision.clickDetect.button.label"] = "按键",
        ["vision.clickDetect.button.hint"] = MouseButtonHint,
        ["vision.clickDetect.button.option.left"] = "左键",
        ["vision.clickDetect.button.option.right"] = "右键",
        ["vision.clickDetect.button.option.middle"] = "中键",
        ["vision.clickDetect.button.option.back"] = "后退键",
        ["vision.clickDetect.button.option.forward"] = "前进键",
        ["vision.clickDetect.offsetX.label"] = "横向偏移",
        ["vision.clickDetect.offsetX.hint"] =
            "点击位置在框中心基础上水平偏移的像素数，默认 0，即点在框中心。",
        ["vision.clickDetect.offsetY.label"] = "纵向偏移",
        ["vision.clickDetect.offsetY.hint"] =
            "点击位置在框中心基础上垂直偏移的像素数，正数向下，默认 0，即点在框中心。",
        ["vision.clickDetect.orderBy.label"] = "命中排序",
        ["vision.clickDetect.orderBy.hint"] = MatchOrderDetectHint,
        ["vision.clickDetect.orderBy.option.reading"] = "从左到右，从上到下",
        ["vision.clickDetect.orderBy.option.readingBack"] = "从右到左，从上到下",
        ["vision.clickDetect.orderBy.option.readingUp"] = "从左到右，从下往上",
        ["vision.clickDetect.orderBy.option.readingBackUp"] = "从右到左，从下往上",
        ["vision.clickDetect.orderBy.option.combined"] = "综合评分",
        ["vision.clickDetect.orderBy.option.near"] = "离指定点最近",
        ["vision.clickDetect.orderBy.option.centre"] = "离画面中心最近",
        ["vision.clickDetect.orderBy.option.random"] = "随机",
        ["vision.clickDetect.nearX.label"] = "指定点 X",
        ["vision.clickDetect.nearX.hint"] = NearPointHint,
        ["vision.clickDetect.nearY.label"] = "指定点 Y",
        ["vision.clickDetect.nearY.hint"] = NearPointHint,
        ["vision.clickDetect.scoreWeight.label"] = "分数权重 %",
        ["vision.clickDetect.scoreWeight.hint"] = ScoreWeightHint,
        ["vision.clickDetect.matchIndex.label"] = "第几个命中",
        ["vision.clickDetect.matchIndex.hint"] = MatchIndexHint,
        ["vision.clickDetect.anchorMode.label"] = "识别方式",
        ["vision.clickDetect.anchorMode.hint"] = AnchorModeHint,
        ["vision.clickDetect.anchorMode.option.screen"] = "屏幕",
        ["vision.clickDetect.anchorMode.option.window"] = "窗口",
        ["vision.clickDetect.variance.label"] = "落点随机范围",
        ["vision.clickDetect.variance.hint"] =
            "落点与框中心最多相差多少个像素，默认 0，即正好点在那个点上。填了数就在这个范围内"
            + "随机取一点。数字要小到整个范围仍落在被点的对象内部。",
        ["vision.clickDetect.confirmMs.label"] = "落手前再确认",
        ["vision.clickDetect.confirmMs.hint"] =
            "点之前先等这么多毫秒再确认一次，单位毫秒，默认 0，即一认出就点。填了数就等这么久"
            + "再确认，仍认得才点；认不得按没找到处理。第二次查看只查一次、不再等，所以画面"
            + "已经变过就直接算没找到。",
        ["vision.clickDetect.return.match.label"] = HitRecordLabel,
        ["vision.clickDetect.return.match.hint"] = HitRecordHintDetect,
        ["vision.clickDetect.return.every.label"] = EveryHitLabel,
        ["vision.clickDetect.return.every.hint"] = EveryHitHint,
        ["vision.clickDetect.returns.label"] = "要留下的结果",
        ["vision.clickDetect.returns.hint"] = ReturnsHintText,

        ["vision.waitStable.name"] = "等画面静止",
        ["vision.waitStable.desc"] =
            "等到画面不再动，让后面的步骤拿到一张不会再变的图，最多等到步骤设置里的「超时」；"
            + "到点这一步算失败。",
        ["vision.waitStable.region.label"] = "搜索区域",
        ["vision.waitStable.region.hint"] = RegionHintText,
        ["vision.waitStable.quietMs.label"] = "静止多久",
        ["vision.waitStable.quietMs.hint"] = "画面一直不变这么久（毫秒）之后才往下走，默认 500。",
        ["vision.waitStable.tolerance.label"] = "容差 %",
        ["vision.waitStable.tolerance.hint"] = "像素颜色差多少以内还算同一个像素，0–100（百分比），默认 5。",
        ["vision.waitStable.changedPercent.label"] = "允许变化 %",
        ["vision.waitStable.changedPercent.hint"] =
            "整块区域里最多有多少比例的像素在动还算静止，0–100（百分比），默认 0.1。"
            + "转动的圆圈、滚动的列表、走动的进度条都会超过这个数。",
        ["vision.waitStable.anchorMode.label"] = "识别方式",
        ["vision.waitStable.anchorMode.hint"] = AnchorModeHint,
        ["vision.waitStable.anchorMode.option.screen"] = "屏幕",
        ["vision.waitStable.anchorMode.option.window"] = "窗口",

        ["vision.capture.name"] = "截屏",
        ["vision.capture.desc"] = "把屏幕的一块区域截取到图像变量里；四个数都不填就是整块屏幕。",
        ["vision.capture.x.label"] = "左上角 X",
        ["vision.capture.x.hint"] = "要截取的那块屏幕的左边界距屏幕左边多少像素；识别方式选"
            + "窗口时，从窗口自己的左边算起。留空就从那条边开始，四个数都留空则读整块屏幕。"
            + "用「框选区域」拖一次会把四个数一起填好。",
        ["vision.capture.y.label"] = "左上角 Y",
        ["vision.capture.y.hint"] = "要截取的那块屏幕的上边界距屏幕上边多少像素；识别方式选"
            + "窗口时，从窗口自己的上边算起。留空就从那条边开始。",
        ["vision.capture.width.label"] = "向右的宽",
        ["vision.capture.width.hint"] = "要截取的那块屏幕有多宽，单位像素，至少 1；从左上角向"
            + "右量，留空就一直量到屏幕右边缘。",
        ["vision.capture.height.label"] = "向下的高",
        ["vision.capture.height.hint"] = "要截取的那块屏幕有多高，单位像素，至少 1；从左上角向"
            + "下量，留空就一直量到屏幕下边缘。",
        ["vision.capture.rect.label"] = "矩形",
        ["vision.capture.rect.hint"] = "一条说明矩形的记录：命中、窗口、截图都带着 left、top、width、height，单位是屏幕像素；要读刚找到或刚截下的那一块时填它。填了记录，旁边四格数字不参与，也不再写进工作流文件。",

        ["vision.captureWindow.name"] = "截取窗口",
        ["vision.captureWindow.desc"] = "把整个窗口连着标题栏一起截取到图像变量里。",
        ["vision.captureWindow.window.label"] = WindowMatchTextLabel,
        ["vision.captureWindow.window.hint"] = WindowTitleHint,
        ["vision.captureWindow.path.label"] = "存到文件",
        ["vision.captureWindow.path.hint"] = CaptureFileHint,

        ["vision.capture.path.label"] = "存到文件",
        ["vision.capture.path.hint"] = CaptureFileHint,

        ["vision.findImage.name"] = "查找图片",
        ["vision.findImage.desc"] = "在屏幕上寻找一张参考图片。",
        ["vision.findImage.images.label"] = "图片文件",
        ["vision.findImage.images.hint"] = "参考图片：文件路径，或截图动作保存的变量（如 shot）。",
        ["vision.findImage.confidence.label"] = "置信度（%）",
        ["vision.findImage.confidence.hint"] = "要求的相似度下限，写成 0 到 100 的百分数，默认 90；屏幕上的样子画得略有不同时调低。",
        ["vision.findImage.region.label"] = "搜索区域",
        ["vision.findImage.region.hint"] = RegionHintText,

        ["vision.waitImage.name"] = "等待图片",
        ["vision.waitImage.desc"] =
            "等待参考图片在屏幕上出现，最多等到步骤设置里的「超时」；到点这一步算失败。",
        ["vision.waitImage.images.label"] = "图片文件",
        ["vision.waitImage.images.hint"] = "要等待的参考图片：文件路径，或截图动作保存的变量。",
        ["vision.waitImage.confidence.label"] = "置信度（%）",
        ["vision.waitImage.confidence.hint"] = "要求的相似度下限，写成 0 到 100 的百分数，默认 90；屏幕上的样子画得略有不同时调低。",

        ["vision.clickImage.name"] = "点击图片",
        ["vision.clickImage.desc"] =
            "在屏幕上找到参考图片并点击它，最多等到步骤设置里的「超时」；到点这一步算失败。",
        ["vision.clickImage.images.label"] = "图片文件",
        ["vision.clickImage.images.hint"] = "图片文件，也可以填前面步骤存下的图片变量。",
        ["vision.clickImage.confidence.label"] = "置信度（%）",
        ["vision.clickImage.confidence.hint"] = "要求的相似度下限，写成 0 到 100 的百分数，默认 90；屏幕上的样子画得略有不同时调低。",
        ["vision.clickImage.offsetX.label"] = "横向偏移",
        ["vision.clickImage.offsetX.hint"] = "点击位置在匹配中心基础上水平偏移的像素数，默认 0，即点在匹配中心。",
        ["vision.clickImage.offsetY.label"] = "纵向偏移",
        ["vision.clickImage.offsetY.hint"] = "点击位置在匹配中心基础上垂直偏移的像素数，正数向下，默认 0，即点在匹配中心。",
        ["vision.clickImage.variance.label"] = "落点随机范围",
        ["vision.clickImage.variance.hint"] =
            "落点与匹配中心最多相差多少个像素，默认 0，即正好点在那个点上。填了数就在这个范围内"
            + "随机取一点，连着点两次不会落在同一个像素上。宽按钮上用它避免看起来像机器点的；"
            + "数字要小到整个范围仍落在被点的对象内部。",
        ["vision.clickImage.confirmMs.label"] = "落手前再确认",
        ["vision.clickImage.confirmMs.hint"] =
            "点之前先等这么多毫秒再确认一次，单位毫秒，默认 0，即一认出就点。填了数就等这么久"
            + "再确认，仍认得才点；认不得按没找到处理。用于按钮一闪而过、或者画面其实已经翻过去"
            + "的情况。第二次查看只查一次、不再等，所以画面已经变过就直接算没找到。",
        ["vision.clickImage.button.label"] = "按键",
        ["vision.clickImage.button.hint"] = MouseButtonHint,

        ["vision.matchColor.name"] = "比色",
        ["vision.matchColor.desc"] =
            "判断一个像素现在是不是这个颜色，立即给出是或否，并把实际看到的颜色一起交回来。",
        ["vision.matchColor.anchorMode.label"] = "识别方式",
        ["vision.matchColor.anchorMode.hint"] = AnchorModeHint,
        ["vision.matchColor.anchorMode.option.screen"] = "屏幕",
        ["vision.matchColor.anchorMode.option.window"] = "窗口",
        ["vision.matchColor.window.label"] = "窗口",
        ["vision.matchColor.window.hint"] = "要看的是这个窗口里的像素。窗口移动后，同一步仍然指向窗口里的同一处。",
        ["vision.matchColor.x.label"] = "X",
        ["vision.matchColor.x.hint"] = "要比较的那一个像素的横坐标，按识别方式选定的基准量起，单位是像素，默认 0。",
        ["vision.matchColor.y.label"] = "Y",
        ["vision.matchColor.y.hint"] = "要比较的那一个像素的纵坐标，按识别方式选定的基准量起，单位是像素，默认 0。",
        ["vision.matchColor.place.label"] = "位置",
        ["vision.matchColor.place.hint"] =
            "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；"
            + "上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",
        ["vision.matchColor.color.label"] = "颜色",
        ["vision.matchColor.color.hint"] =
            "像素应该显示的颜色，按 #RRGGBB 写，默认 #000000。用吸管取色时，取到的那一点同时写进 X、Y。",
        ["vision.matchColor.tolerance.label"] = "容差 %",
        ["vision.matchColor.tolerance.hint"] =
            "允许的颜色偏差，0–100（百分比），默认 5。5% 相当于每个通道各自可以偏离约 13 级（满值 255）；"
            + "0 表示三个通道必须完全一致。",
        ["vision.matchColor.return.matches.label"] = "是否就是这个颜色",
        ["vision.matchColor.return.matches.hint"] =
            "颜色在容差内为真，否则为假。不匹配是一个结果，不是失败：这一步照常成功。",
        ["vision.matchColor.return.color.label"] = "实际看到的颜色",
        ["vision.matchColor.return.color.hint"] =
            "这个像素此刻真实的颜色，写成 #RRGGBB。答案是「否」的时候，要看的就是这一行。",
        ["vision.matchColor.return.delta.label"] = "偏差 %",
        ["vision.matchColor.return.delta.hint"] =
            "实际颜色与期望颜色差多远，0 表示完全一致，100 表示两种最远的颜色。调容差时用它判断「差多少」而不是凭感觉试。",
        ["vision.matchColor.returns.label"] = "要留下的结果",
        ["vision.matchColor.returns.hint"] = ReturnsHintText,

        ["vision.getPixel.name"] = "取色",
        ["vision.getPixel.desc"] = "读取某个像素的颜色。",
        ["vision.getPixel.x.label"] = "X",
        ["vision.getPixel.x.hint"] = "取样点的横坐标，按识别方式选定的基准量起，单位是像素，默认 0。",
        ["vision.getPixel.y.label"] = "Y",
        ["vision.getPixel.y.hint"] = "取样点的纵坐标，按识别方式选定的基准量起，单位是像素，默认 0。",
        ["vision.getPixel.place.label"] = "位置",
        ["vision.getPixel.place.hint"] = "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",

        ["vision.waitColor.name"] = "等待颜色",
        ["vision.waitColor.desc"] =
            "等待某个像素变成指定颜色，最多等到步骤设置里的「超时」；到点这一步算失败。",
        ["vision.waitColor.x.label"] = "X",
        ["vision.waitColor.x.hint"] = "监视点的横坐标，按识别方式选定的基准量起，单位是像素，默认 0。",
        ["vision.waitColor.y.label"] = "Y",
        ["vision.waitColor.y.hint"] = "监视点的纵坐标，按识别方式选定的基准量起，单位是像素，默认 0。",
        ["vision.waitColor.place.label"] = "位置",
        ["vision.waitColor.place.hint"] = "说明位置的记录：命中、窗口、元素都带有 x、y，取自该矩形的中心，单位为屏幕像素；上一步刚找到的结果可直接填入此处。填写记录后，旁边两格数字不再参与，也不再写入工作流文件。",
        ["vision.waitColor.color.label"] = "颜色",
        ["vision.waitColor.color.hint"] = "像素需要显示的颜色，按 #RRGGBB 写，默认 #000000。用放大镜取色时，取到的那一点同时写进 X、Y。",
        ["vision.waitColor.tolerance.label"] = "容差 %",
        ["vision.waitColor.tolerance.hint"] = "允许的颜色偏差，0–100（百分比），默认 5。",

        // ---------------------------------------------------------------------- ocr
        ["ocr.recognize.name"] = "识别文字",
        ["ocr.recognize.desc"] = "识别屏幕上几块区域里的文字；一处都不填就是整块屏幕。",
        ["ocr.recognize.region.label"] = "搜索区域",
        ["ocr.recognize.region.hint"] = RegionHintText,
        ["ocr.recognize.content.label"] = "读取内容",
        ["ocr.recognize.content.hint"] = ContentHint,
        ["ocr.recognize.contentPattern.label"] = ContentPatternLabel,
        ["ocr.recognize.contentPattern.hint"] = ContentPatternHint,
        ["ocr.recognize.table.label"] = "按表格读",
        ["ocr.recognize.table.hint"] = "按屏幕上的位置分行分列：变量是表格（每行一项、每项是一条"
            + "记录，键是格子的列号 A、B、C），变量.text 是同样的内容按行拼成的文本（行与行之间换行、"
            + "单元格之间制表符）。没有表格线也能用，靠的是文字的位置。",
        ["ocr.recognize.preprocess.label"] = "画面预处理",
        ["ocr.recognize.preprocess.hint"] = "识别前的画面处理：灰度化去掉颜色；黑白在灰度化后"
            + "再拉开明暗对比（分界值取整幅图的平均亮度，因此深色与浅色主题均可使用）；"
            + "放大两倍用于较小的文字；最后一项同时执行前两项。"
            + "文字清晰且大小合适时无需处理，只会略增加耗时。",
        ["ocr.recognize.colorFilter.label"] = "文字颜色",
        ["ocr.recognize.colorFilter.hint"] = ColourFilterHint,
        ["ocr.recognize.colorTolerance.label"] = "颜色容差 %",
        ["ocr.recognize.colorTolerance.hint"] = ColourToleranceHint,
        ["ocr.recognize.fixText.label"] = "纠错表",
        ["ocr.recognize.fixText.hint"] = FixTextHint,

        ["ocr.findText.name"] = "查找文字",
        ["ocr.findText.desc"] = "在屏幕上搜索指定文字。",
        ["ocr.findText.queryText.label"] = "要查找的文字",
        ["ocr.findText.queryText.hint"] = "要搜索的文字。按一个值读取，变量或表达式都可以写成它；怎么比由下面的「匹配方式」决定。",
        ["ocr.findText.region.label"] = "搜索区域",
        ["ocr.findText.region.hint"] = RegionHintText,
        ["ocr.findText.matchMode.label"] = "匹配方式",
        ["ocr.findText.matchMode.hint"] = TextMatchHint,
        ["ocr.findText.expected.label"] = "整段须匹配",
        ["ocr.findText.expected.hint"] = ExpectedHint,
        ["ocr.findText.return.match.label"] = HitRecordLabel,
        ["ocr.findText.return.match.hint"] = HitRecordHintText,
        ["ocr.findText.return.found.label"] = "是否找到",
        ["ocr.findText.return.found.hint"] = "找到时真，没找到时为假；没找到不让这一步失败。",
        ["ocr.findText.return.every.label"] = EveryHitLabel,
        ["ocr.findText.return.every.hint"] = EveryHitHint,
        ["ocr.findText.minScore.label"] = "最低识别分",
        ["ocr.findText.minScore.hint"] = MinScoreHint,
        ["ocr.findText.orderBy.label"] = "命中排序",
        ["ocr.findText.orderBy.hint"] = MatchOrderReadHint,
        ["ocr.findText.orderBy.option.reading"] = "按识别顺序",
        ["ocr.findText.orderBy.option.score"] = "分数最高",
        ["ocr.findText.orderBy.option.area"] = "面积最大",
        ["ocr.findText.orderBy.option.random"] = "随机",
        ["ocr.findText.content.label"] = "读取内容",
        ["ocr.findText.content.hint"] = ContentHint,
        ["ocr.findText.contentPattern.label"] = ContentPatternLabel,
        ["ocr.findText.contentPattern.hint"] = ContentPatternHint,
        ["ocr.findText.preprocess.label"] = "画面预处理",
        ["ocr.findText.preprocess.hint"] = "识别前的画面处理：灰度 / 黑白 / 放大两倍 / "
            + "放大并黑白。黑白的分界取整幅图的平均亮度；放大后读到的位置会按比例换算回"
            + "屏幕像素，因此找到的位置仍可直接点击。",
        ["ocr.findText.colorFilter.label"] = "文字颜色",
        ["ocr.findText.colorFilter.hint"] = ColourFilterHint,
        ["ocr.findText.colorTolerance.label"] = "颜色容差 %",
        ["ocr.findText.colorTolerance.hint"] = ColourToleranceHint,
        ["ocr.findText.fixText.label"] = "纠错表",
        ["ocr.findText.fixText.hint"] = FixTextHint,

        ["ocr.clickText.name"] = "点击文字",
        ["ocr.clickText.desc"] =
            "在屏幕上找到文字并点击它，最多等到步骤设置里的「超时」；到点这一步算失败。",
        ["ocr.clickText.queryText.label"] = "要查找的文字",
        ["ocr.clickText.queryText.hint"] = "要查找的文字，例如 Save，默认空着要自己填。整段按一个值读，所以变量或算式都能放在这里。",
        ["ocr.clickText.region.label"] = "搜索区域",
        ["ocr.clickText.region.hint"] = RegionHintText,
        ["ocr.clickText.anchorMode.label"] = "识别方式",
        ["ocr.clickText.anchorMode.hint"] = AnchorModeHint,
        ["ocr.clickText.anchorMode.option.screen"] = "屏幕",
        ["ocr.clickText.anchorMode.option.window"] = "窗口",
        ["ocr.clickText.matchMode.label"] = "匹配方式",
        ["ocr.clickText.matchMode.hint"] = TextMatchHint,
        ["ocr.clickText.expected.label"] = "整段须匹配",
        ["ocr.clickText.expected.hint"] = ExpectedHint,
        ["ocr.clickText.offsetX.label"] = "横向偏移",
        ["ocr.clickText.offsetX.hint"] = "点击位置在匹配中心基础上水平偏移的像素数，默认 0，即点在匹配中心。",
        ["ocr.clickText.offsetY.label"] = "纵向偏移",
        ["ocr.clickText.offsetY.hint"] = "点击位置在匹配中心基础上垂直偏移的像素数，正数向下，默认 0，即点在匹配中心。",
        ["ocr.clickText.variance.label"] = "落点随机范围",
        ["ocr.clickText.variance.hint"] =
            "落点与读到的文字中心最多相差多少个像素，默认 0，即正好点在那个点上。填了数就在"
            + "这个范围内随机取一点，连着点两次不会落在同一个像素上。",
        ["ocr.clickText.confirmMs.label"] = "落手前再确认",
        ["ocr.clickText.confirmMs.hint"] =
            "点之前先等这么多毫秒再看一次，单位毫秒，默认 0，即一认出就点。填了数就等这么久再"
            + "看一眼，这次仍读得到才点；这次读不到按没找到处理。用于那一行文字已经被替掉的情"
            + "况。第二次查看只查一次、不再等，所以文字已经没了就直接算没找到。",
        ["ocr.clickText.minScore.label"] = "最低识别分",
        ["ocr.clickText.minScore.hint"] = MinScoreHint,
        ["ocr.clickText.orderBy.label"] = "命中排序",
        ["ocr.clickText.orderBy.hint"] = MatchOrderReadHint,
        ["ocr.clickText.orderBy.option.reading"] = "按识别顺序",
        ["ocr.clickText.orderBy.option.score"] = "分数最高",
        ["ocr.clickText.orderBy.option.area"] = "面积最大",
        ["ocr.clickText.orderBy.option.random"] = "随机",
        ["ocr.clickText.content.label"] = "读取内容",
        ["ocr.clickText.content.hint"] = ContentHint,
        ["ocr.clickText.contentPattern.label"] = ContentPatternLabel,
        ["ocr.clickText.contentPattern.hint"] = ContentPatternHint,
        ["ocr.clickText.preprocess.label"] = "画面预处理",
        ["ocr.clickText.preprocess.hint"] = "识别前的画面处理：灰度 / 黑白 / 放大两倍 / "
            + "放大并黑白。黑白的分界取整幅图的平均亮度。",
        ["ocr.clickText.colorFilter.label"] = "文字颜色",
        ["ocr.clickText.colorFilter.hint"] = ColourFilterHint,
        ["ocr.clickText.colorTolerance.label"] = "颜色容差 %",
        ["ocr.clickText.colorTolerance.hint"] = ColourToleranceHint,
        ["ocr.clickText.fixText.label"] = "纠错表",
        ["ocr.clickText.fixText.hint"] = FixTextHint,
        ["ocr.clickText.button.label"] = "按键",
        ["ocr.clickText.button.hint"] = MouseButtonHint,

        // ---------------------------------------------------------------------- uia
        ["uia.exists.name"] = "界面元素是否存在",
        ["uia.exists.desc"] = "看一次某个界面元素是否存在（UI Automation）。",
        ["uia.exists.window.label"] = WindowMatchTextLabel,
        ["uia.exists.uiSelector.label"] = "选择器",
        ["uia.exists.uiSelector.hint"] = "元素选择器，例如 Button[name='Save']。" + SelectorPickHint,
        ["uia.exists.narrow.label"] = "条件",
        ["uia.exists.narrow.hint"] = "要查看的那个元素" + UiNarrowHint,
        ["uia.exists.anchorElement.label"] = "锚点元素",
        ["uia.exists.anchorElement.hint"] = AnchorElementHint,
        ["uia.exists.anchorSide.label"] = "在哪一边",
        ["uia.exists.anchorSide.hint"] = AnchorSideHint,
        ["uia.exists.anchorSide.option.left"] = "左边",
        ["uia.exists.anchorSide.option.right"] = "右边",
        ["uia.exists.anchorSide.option.above"] = "上边",
        ["uia.exists.anchorSide.option.below"] = "下边",
        ["uia.exists.anchorGap.label"] = "至少隔开",
        ["uia.exists.anchorGap.hint"] = AnchorGapHint,
        ["uia.exists.matchIndex.label"] = "第几个命中",
        ["uia.exists.matchIndex.hint"] = "选择器可能匹配到多个元素，这里填要的是第几个。" + MatchIndexHint,

        ["uia.find.name"] = "查找界面元素",
        ["uia.find.desc"] = "查找一个 UI Automation 元素，并记住它在屏幕上的位置。",
        ["uia.find.window.label"] = WindowMatchTextLabel,
        ["uia.find.uiSelector.label"] = "选择器",
        ["uia.find.uiSelector.hint"] = "元素选择器，例如 Button[name='Save']。" + SelectorPickHint,
        ["uia.find.narrow.label"] = "条件",
        ["uia.find.narrow.hint"] = "要找的那个元素" + UiNarrowHint,
        ["uia.find.anchorElement.label"] = "锚点元素",
        ["uia.find.anchorElement.hint"] = AnchorElementHint,
        ["uia.find.anchorSide.label"] = "在哪一边",
        ["uia.find.anchorSide.hint"] = AnchorSideHint,
        ["uia.find.anchorSide.option.left"] = "左边",
        ["uia.find.anchorSide.option.right"] = "右边",
        ["uia.find.anchorSide.option.above"] = "上边",
        ["uia.find.anchorSide.option.below"] = "下边",
        ["uia.find.anchorGap.label"] = "至少隔开",
        ["uia.find.anchorGap.hint"] = AnchorGapHint,
        ["uia.find.matchIndex.label"] = "第几个命中",
        ["uia.find.matchIndex.hint"] = MatchIndexHint,
        ["uia.find.return.match.label"] = HitRecordLabel,
        ["uia.find.return.match.hint"] = HitRecordHintElement,
        ["uia.find.return.found.label"] = "是否找到",
        ["uia.find.return.found.hint"] = "找到时真，没找到时为假；没找到不让这一步失败。",
        ["uia.find.return.every.label"] = EveryHitLabel,
        ["uia.find.return.every.hint"] = EveryHitHint,

        ["uia.waitElement.name"] = "等待界面元素",
        ["uia.waitElement.desc"] = "等一个界面元素出现（UI Automation）。",
        ["uia.waitElement.window.label"] = WindowMatchTextLabel,
        ["uia.waitElement.uiSelector.label"] = "选择器",
        ["uia.waitElement.uiSelector.hint"] = "元素选择器，例如 Button[name='Save']。" + SelectorPickHint,
        ["uia.waitElement.narrow.label"] = "条件",
        ["uia.waitElement.narrow.hint"] = "要等到的那个元素" + UiNarrowHint,
        ["uia.waitElement.anchorElement.label"] = "锚点元素",
        ["uia.waitElement.anchorElement.hint"] = AnchorElementHint,
        ["uia.waitElement.anchorSide.label"] = "在哪一边",
        ["uia.waitElement.anchorSide.hint"] = AnchorSideHint,
        ["uia.waitElement.anchorSide.option.left"] = "左边",
        ["uia.waitElement.anchorSide.option.right"] = "右边",
        ["uia.waitElement.anchorSide.option.above"] = "上边",
        ["uia.waitElement.anchorSide.option.below"] = "下边",
        ["uia.waitElement.anchorGap.label"] = "至少隔开",
        ["uia.waitElement.anchorGap.hint"] = AnchorGapHint,
        ["uia.waitElement.matchIndex.label"] = "第几个命中",
        ["uia.waitElement.matchIndex.hint"] =
            "选择器可能匹配到多个元素，这里填要等的是第几个。" + MatchIndexHint,
        ["uia.waitElement.intervalMs.label"] = "轮询间隔",
        ["uia.waitElement.intervalMs.hint"] = "两次检查之间隔多久，单位是毫秒，范围 0 到 60000，默认 200；留空按屏幕刷新一次的时间。",
        ["uia.waitElement.returns.label"] = "要留下的结果",
        ["uia.waitElement.returns.hint"] = ReturnsHintText,

        ["uia.click.name"] = "点击界面元素",
        ["uia.click.desc"] = "点击一个界面元素（UI Automation）。",
        ["uia.click.window.label"] = WindowMatchTextLabel,
        ["uia.click.uiSelector.label"] = "选择器",
        ["uia.click.uiSelector.hint"] = "元素选择器，例如 Button[name='Save']。" + SelectorPickHint,
        ["uia.click.narrow.label"] = "条件",
        ["uia.click.narrow.hint"] = "要点击的那个元素" + UiNarrowHint,
        ["uia.click.anchorElement.label"] = "锚点元素",
        ["uia.click.anchorElement.hint"] = AnchorElementHint,
        ["uia.click.anchorSide.label"] = "在哪一边",
        ["uia.click.anchorSide.hint"] = AnchorSideHint,
        ["uia.click.anchorSide.option.left"] = "左边",
        ["uia.click.anchorSide.option.right"] = "右边",
        ["uia.click.anchorSide.option.above"] = "上边",
        ["uia.click.anchorSide.option.below"] = "下边",
        ["uia.click.anchorGap.label"] = "至少隔开",
        ["uia.click.anchorGap.hint"] = AnchorGapHint,
        ["uia.click.matchIndex.label"] = "第几个命中",
        ["uia.click.matchIndex.hint"] = "选择器可能匹配到多个元素，这里填要点击的是第几个。" + MatchIndexHint,
        ["uia.click.button.label"] = "按键",
        ["uia.click.button.hint"] = MouseButtonHint,

        ["uia.invoke.name"] = "按下界面元素",
        ["uia.invoke.desc"] = "用元素自己的方式完成它的默认动作，不移动鼠标。",
        ["uia.invoke.window.label"] = WindowMatchTextLabel,
        ["uia.invoke.uiSelector.label"] = "选择器",
        ["uia.invoke.uiSelector.hint"] = "元素选择器，例如 Button[name='Save']。" + SelectorPickHint,
        ["uia.invoke.narrow.label"] = "条件",
        ["uia.invoke.narrow.hint"] = "要按下的那个元素" + UiNarrowHint,
        ["uia.invoke.anchorElement.label"] = "锚点元素",
        ["uia.invoke.anchorElement.hint"] = AnchorElementHint,
        ["uia.invoke.anchorSide.label"] = "在哪一边",
        ["uia.invoke.anchorSide.hint"] = AnchorSideHint,
        ["uia.invoke.anchorSide.option.left"] = "左边",
        ["uia.invoke.anchorSide.option.right"] = "右边",
        ["uia.invoke.anchorSide.option.above"] = "上边",
        ["uia.invoke.anchorSide.option.below"] = "下边",
        ["uia.invoke.anchorGap.label"] = "至少隔开",
        ["uia.invoke.anchorGap.hint"] = AnchorGapHint,
        ["uia.invoke.matchIndex.label"] = "第几个命中",
        ["uia.invoke.matchIndex.hint"] = "选择器可能匹配到多个元素，这里填要按下的是第几个。" + MatchIndexHint,

        ["uia.setText.name"] = "设置界面元素文本",
        ["uia.setText.desc"] = "向 UI Automation 元素输入文本。",
        ["uia.setText.window.label"] = WindowMatchTextLabel,
        ["uia.setText.uiSelector.label"] = "选择器",
        ["uia.setText.uiSelector.hint"] = "元素选择器，例如 Button[name='Save']。" + SelectorPickHint,
        ["uia.setText.narrow.label"] = "条件",
        ["uia.setText.narrow.hint"] = "要填写的那个元素" + UiNarrowHint,
        ["uia.setText.anchorElement.label"] = "锚点元素",
        ["uia.setText.anchorElement.hint"] = AnchorElementHint,
        ["uia.setText.anchorSide.label"] = "在哪一边",
        ["uia.setText.anchorSide.hint"] = AnchorSideHint,
        ["uia.setText.anchorSide.option.left"] = "左边",
        ["uia.setText.anchorSide.option.right"] = "右边",
        ["uia.setText.anchorSide.option.above"] = "上边",
        ["uia.setText.anchorSide.option.below"] = "下边",
        ["uia.setText.anchorGap.label"] = "至少隔开",
        ["uia.setText.anchorGap.hint"] = AnchorGapHint,
        ["uia.setText.matchIndex.label"] = "第几个命中",
        ["uia.setText.matchIndex.hint"] = "选择器可能匹配到多个元素，这里填要写入的是第几个。" + MatchIndexHint,
        ["uia.setText.valueText.label"] = "文本",
        ["uia.setText.valueText.hint"] = "写进这个元素的文本，可以填变量或算式。",
        ["uia.setText.clearFirst.label"] = "先清空",
        ["uia.setText.clearFirst.hint"] = "写入前先清空元素里已有的内容，默认开；要接着原有内容往下写时关掉它。",

        ["uia.read.name"] = "读取界面元素",
        ["uia.read.desc"] = "读取一个 UI Automation 元素能说出的全部内容。",
        ["uia.read.window.label"] = WindowMatchTextLabel,
        ["uia.read.uiSelector.label"] = "选择器",
        ["uia.read.uiSelector.hint"] = "元素选择器，例如 Button[name='Save']。" + SelectorPickHint,
        ["uia.read.narrow.label"] = "条件",
        ["uia.read.narrow.hint"] = "要读取的那个元素" + UiNarrowHint,
        ["uia.read.anchorElement.label"] = "锚点元素",
        ["uia.read.anchorElement.hint"] = AnchorElementHint,
        ["uia.read.anchorSide.label"] = "在哪一边",
        ["uia.read.anchorSide.hint"] = AnchorSideHint,
        ["uia.read.anchorSide.option.left"] = "左边",
        ["uia.read.anchorSide.option.right"] = "右边",
        ["uia.read.anchorSide.option.above"] = "上边",
        ["uia.read.anchorSide.option.below"] = "下边",
        ["uia.read.anchorGap.label"] = "至少隔开",
        ["uia.read.anchorGap.hint"] = AnchorGapHint,
        ["uia.read.matchIndex.label"] = "第几个命中",
        ["uia.read.matchIndex.hint"] = "选择器可能匹配到多个元素，这里填要读取的是第几个。" + MatchIndexHint,
        ["uia.read.return.element.label"] = "元素",
        ["uia.read.return.element.hint"] = "这个元素自己说出的内容，一条记录：enabled 与 visible、"
            + "value、name、automationId、controlType，然后是 x、y（它的中心），以及 left、top、"
            + "width、height 与 box。"
            + "取其中一项用 field(变量, \"value\")。value 是元素持有的内容，输入框里的文字、"
            + "按钮上的标题，元素本身不持有内容时为空。",

        ["uia.waitElement.return.element.label"] = "等到的元素",
        ["uia.waitElement.return.element.hint"] = "让这一次等待结束的那个元素，与「读取界面元素」同一种记录："
            + "enabled 与 visible、value、name、automationId、controlType，然后是 x、y（它的中心），"
            + "以及 left、top、width、height 与 box。取其中一项用 field(变量, \"value\")；"
            + "等一个输入框出现再看它里面写着什么，一条步骤就够了，读到的就是让等待结束的那一个。",

        ["uia.select.name"] = "选择界面列表项",
        ["uia.select.desc"] = "在下拉框、列表或标签页里选中一项。",
        ["uia.select.window.label"] = WindowMatchTextLabel,
        ["uia.select.uiSelector.label"] = "选择器",
        ["uia.select.uiSelector.hint"] = "下拉框、列表或标签页的选择器。" + SelectorPickHint,
        ["uia.select.narrow.label"] = "条件",
        ["uia.select.narrow.hint"] = "要选的那个元素" + UiNarrowHint,
        ["uia.select.anchorElement.label"] = "锚点元素",
        ["uia.select.anchorElement.hint"] = AnchorElementHint,
        ["uia.select.anchorSide.label"] = "在哪一边",
        ["uia.select.anchorSide.hint"] = AnchorSideHint,
        ["uia.select.anchorSide.option.left"] = "左边",
        ["uia.select.anchorSide.option.right"] = "右边",
        ["uia.select.anchorSide.option.above"] = "上边",
        ["uia.select.anchorSide.option.below"] = "下边",
        ["uia.select.anchorGap.label"] = "至少隔开",
        ["uia.select.anchorGap.hint"] = AnchorGapHint,
        ["uia.select.matchIndex.label"] = "第几个命中",
        ["uia.select.matchIndex.hint"] = "选择器可能匹配到多个控件，这里填要操作的是第几个。" + MatchIndexHint,
        ["uia.select.item.label"] = "选项文字",
        ["uia.select.item.hint"] = "要选中的那一项显示的文字，也可以由 变量 提供（比如刚从别处读回来的值）。留空就填下面的序号。",
        ["uia.select.itemIndex.label"] = "选项序号",
        ["uia.select.itemIndex.hint"] = "要选第几项，从 1 开始数；默认 0，表示用上面写的文字来选。",

        ["uia.check.name"] = "勾选界面复选框",
        ["uia.check.desc"] = "把勾选框、开关或单选框打开或关掉。",
        ["uia.check.window.label"] = WindowMatchTextLabel,
        ["uia.check.uiSelector.label"] = "选择器",
        ["uia.check.uiSelector.hint"] = "勾选框、开关或单选框的选择器。" + SelectorPickHint,
        ["uia.check.narrow.label"] = "条件",
        ["uia.check.narrow.hint"] = "要勾选的那个元素" + UiNarrowHint,
        ["uia.check.anchorElement.label"] = "锚点元素",
        ["uia.check.anchorElement.hint"] = AnchorElementHint,
        ["uia.check.anchorSide.label"] = "在哪一边",
        ["uia.check.anchorSide.hint"] = AnchorSideHint,
        ["uia.check.anchorSide.option.left"] = "左边",
        ["uia.check.anchorSide.option.right"] = "右边",
        ["uia.check.anchorSide.option.above"] = "上边",
        ["uia.check.anchorSide.option.below"] = "下边",
        ["uia.check.anchorGap.label"] = "至少隔开",
        ["uia.check.anchorGap.hint"] = AnchorGapHint,
        ["uia.check.matchIndex.label"] = "第几个命中",
        ["uia.check.matchIndex.hint"] = "选择器可能匹配到多个控件，这里填要操作的是第几个。" + MatchIndexHint,
        ["uia.check.checkState.label"] = "状态",
        ["uia.check.checkState.hint"] = "要把它怎么样，默认打开。“反过来”是不管现在是什么状态都切成另一种，工作流不知道"
            + "开始时是什么状态时用这个。",
        ["uia.check.checkState.option.on"] = "打开",
        ["uia.check.checkState.option.off"] = "关闭",
        ["uia.check.checkState.option.toggle"] = "反过来",

        ["uia.expand.name"] = "展开/收起界面节点",
        ["uia.expand.desc"] = "展开或收起树节点、菜单、折叠面板。",
        ["uia.expand.window.label"] = WindowMatchTextLabel,
        ["uia.expand.uiSelector.label"] = "选择器",
        ["uia.expand.uiSelector.hint"] = "要展开或收起的节点选择器。" + SelectorPickHint,
        ["uia.expand.narrow.label"] = "条件",
        ["uia.expand.narrow.hint"] = "要展开或收起的那个元素" + UiNarrowHint,
        ["uia.expand.anchorElement.label"] = "锚点元素",
        ["uia.expand.anchorElement.hint"] = AnchorElementHint,
        ["uia.expand.anchorSide.label"] = "在哪一边",
        ["uia.expand.anchorSide.hint"] = AnchorSideHint,
        ["uia.expand.anchorSide.option.left"] = "左边",
        ["uia.expand.anchorSide.option.right"] = "右边",
        ["uia.expand.anchorSide.option.above"] = "上边",
        ["uia.expand.anchorSide.option.below"] = "下边",
        ["uia.expand.anchorGap.label"] = "至少隔开",
        ["uia.expand.anchorGap.hint"] = AnchorGapHint,
        ["uia.expand.matchIndex.label"] = "第几个命中",
        ["uia.expand.matchIndex.hint"] = "选择器可能匹配到多个控件，这里填要操作的是第几个。" + MatchIndexHint,
        ["uia.expand.expandState.label"] = "状态",
        ["uia.expand.expandState.hint"] = "要展开、收起，还是不管现在是哪种都切成另一种，默认展开。",
        ["uia.expand.expandState.option.expand"] = "展开",
        ["uia.expand.expandState.option.collapse"] = "收起",
        ["uia.expand.expandState.option.toggle"] = "反过来",

        ["uia.scrollIntoView.name"] = "滚动界面元素到可见",
        ["uia.scrollIntoView.desc"] = "把列表或面板里的某个元素滚动到看得见的位置。",
        ["uia.scrollIntoView.window.label"] = WindowMatchTextLabel,
        ["uia.scrollIntoView.uiSelector.label"] = "选择器",
        ["uia.scrollIntoView.uiSelector.hint"] = "要滚动到可见的元素选择器。" + SelectorPickHint,
        ["uia.scrollIntoView.narrow.label"] = "条件",
        ["uia.scrollIntoView.narrow.hint"] = "要滚到眼前的那个元素" + UiNarrowHint,
        ["uia.scrollIntoView.anchorElement.label"] = "锚点元素",
        ["uia.scrollIntoView.anchorElement.hint"] = AnchorElementHint,
        ["uia.scrollIntoView.anchorSide.label"] = "在哪一边",
        ["uia.scrollIntoView.anchorSide.hint"] = AnchorSideHint,
        ["uia.scrollIntoView.anchorSide.option.left"] = "左边",
        ["uia.scrollIntoView.anchorSide.option.right"] = "右边",
        ["uia.scrollIntoView.anchorSide.option.above"] = "上边",
        ["uia.scrollIntoView.anchorSide.option.below"] = "下边",
        ["uia.scrollIntoView.anchorGap.label"] = "至少隔开",
        ["uia.scrollIntoView.anchorGap.hint"] = AnchorGapHint,
        ["uia.scrollIntoView.matchIndex.label"] = "第几个命中",
        ["uia.scrollIntoView.matchIndex.hint"] = "选择器可能匹配到多个控件，这里填要操作的是第几个。" + MatchIndexHint,

        ["uia.readTable.name"] = "读取界面表格",
        ["uia.readTable.desc"] = "把界面上的表格或网格读成一个按行存放的列表。",
        ["uia.readTable.window.label"] = WindowMatchTextLabel,
        ["uia.readTable.uiSelector.label"] = "选择器",
        ["uia.readTable.uiSelector.hint"] = "表格或网格的选择器。" + SelectorPickHint,
        ["uia.readTable.narrow.label"] = "条件",
        ["uia.readTable.narrow.hint"] = "要读取的那张表格" + UiNarrowHint,
        ["uia.readTable.anchorElement.label"] = "锚点元素",
        ["uia.readTable.anchorElement.hint"] = AnchorElementHint,
        ["uia.readTable.anchorSide.label"] = "在哪一边",
        ["uia.readTable.anchorSide.hint"] = AnchorSideHint,
        ["uia.readTable.anchorSide.option.left"] = "左边",
        ["uia.readTable.anchorSide.option.right"] = "右边",
        ["uia.readTable.anchorSide.option.above"] = "上边",
        ["uia.readTable.anchorSide.option.below"] = "下边",
        ["uia.readTable.anchorGap.label"] = "至少隔开",
        ["uia.readTable.anchorGap.hint"] = AnchorGapHint,
        ["uia.readTable.matchIndex.label"] = "第几个命中",
        ["uia.readTable.matchIndex.hint"] = "选择器可能匹配到多个控件，这里填要读取的是第几个。" + MatchIndexHint,
        ["uia.readTable.maxRows.label"] = "读取行数",
        ["uia.readTable.maxRows.hint"] = "最多读取前多少行数据，范围为 1 到 10000，默认 100。整行都是空的会被跳过："
            + "放列标题的那一行、有些表格底部留着用来输入新记录的空白行，都不是数据。",

        ["uia.focusWindow.name"] = "窗口置前",
        ["uia.focusWindow.desc"] = "把某个窗口切换到最前面。",
        ["uia.focusWindow.window.label"] = WindowMatchTextLabel,
        ["uia.focusWindow.window.hint"] = "窗口标题，或保存标题的 变量。可以用“拾取窗口”从当前打开的窗口里选一个。",

        // ---------------------------------------------------------------- browser
        ["browser.open.name"] = "打开浏览器",
        ["browser.open.desc"] = "启动浏览器并打开一个网址。",
        ["browser.open.browser.label"] = "浏览器",
        ["browser.open.browser.hint"] = "驱动哪个浏览器，默认 Edge。Edge 是 Windows 自带的，无需安装其他组件；"
            + "Chrome 和 Playwright 自己下载的那几个内核，机器上没有时会给出安装命令。",
        ["browser.open.browser.option.edge"] = "Edge（Windows 自带）",
        ["browser.open.browser.option.chrome"] = "Chrome",
        ["browser.open.browser.option.chromium"] = "Chromium",
        ["browser.open.browser.option.firefox"] = "Firefox",
        ["browser.open.browser.option.webkit"] = "WebKit",
        ["browser.open.url.label"] = "网址",
        ["browser.open.url.hint"] = "要打开的页面。默认留空，表示只开浏览器，不打开页面。按一个值读取，变量或表达式都可以写成它。",
        ["browser.open.headless.label"] = "不显示窗口",
        ["browser.open.headless.hint"] = "不显示浏览器窗口。默认不勾选；勾选后速度更快，但运行过程中看不到页面。",
        ["browser.open.profile.label"] = "档案",
        ["browser.open.profile.hint"] = "给这个浏览器自己的登录状态起一个名字，以后用这个名字打开的就是"
            + "已经登录过的那一份：登录状态与 Cookie 都留在里面。默认留空，表示每次都是全新的浏览器。名字是"
            + "程序旁边 browsers 文件夹里的一格（写不进去时改用 %LOCALAPPDATA%\\WhaleGenie\\browsers，"
            + "见「程序自己的文件放哪儿」），其中的 变量 会替换成它的值。同一时刻只开一份浏览器，所以"
            + "这一步写了别的档案名会先关掉前一份再打开新的。",

        ["browser.goTo.name"] = "转到网址",
        ["browser.goTo.desc"] = "让浏览器当前页面转到另一个网址。",
        ["browser.goTo.url.label"] = "网址",
        ["browser.goTo.url.hint"] = "要让当前页面转到的网址。按一个值读取，变量或表达式都可以写成它。"
            + "等页面加载完要多久由这一步设置里的「超时」说，默认 10000 毫秒。",

        ["browser.click.name"] = "点击网页元素",
        ["browser.click.desc"] = "点击网页上选择器指定的元素。",
        ["browser.click.pageSelector.label"] = "选择器",
        ["browser.click.pageSelector.hint"] = PageTargetHint + "元素在哪，写法是 Playwright 的选择器。"
            + "选择器像 CSS，也能按文字找：「text=登录」认的是显示这段文字的元素。",
        ["browser.click.clickHow.label"] = "怎么点",
        ["browser.click.clickHow.hint"] = "怎么点这个元素。左键单击是默认，接下来要去别处或按下按钮时用它；"
            + "左键双击用在单击后即变为输入框的位置，例如表格里的一行；右键单击弹出页面自己的菜单，"
            + "菜单中的项目只能由它打开。",
        ["browser.click.clickHow.option.single"] = "左键单击",
        ["browser.click.clickHow.option.double"] = "左键双击",
        ["browser.click.clickHow.option.right"] = "右键单击",
        ["browser.click.force.label"] = "硬点",
        ["browser.click.force.hint"] = "元素被挡住、被禁用或还在移动时也点下去。默认不勾选，也建议不勾："
            + "页面挡住不让点的按钮，多半是这一步点下去也达不到作者想要的结果。页面用一层不可见元素遮盖"
            + "自己的按钮时，才需要勾上它。",
        ["browser.click.matchIndex.label"] = "第几个命中",
        ["browser.click.narrow.label"] = "条件",
        ["browser.click.narrow.hint"] = "要点击的那个元素" + NarrowHint,
        ["browser.click.matchIndex.hint"] = PageMatchIndexHint("要点击的"),

        ["browser.fill.name"] = "填写网页输入",
        ["browser.fill.desc"] = "往选择器指定的元素里输入文本。",
        ["browser.fill.pageSelector.label"] = "选择器",
        ["browser.fill.pageSelector.hint"] = PageTargetHint + "要输入到哪个元素，写法与「点击元素」相同。",
        ["browser.fill.fillText.label"] = "文本",
        ["browser.fill.fillText.hint"] = "要输入的内容。按一个值读取，变量或表达式都可以写成它，所以可以把别处读到的值输入进来。",
        ["browser.fill.fillHow.label"] = "怎么填",
        ["browser.fill.fillHow.hint"] = "文字怎么进到这个元素里。「一次填好」更快，普通输入框用它就够了；"
            + "「逐键输入」是一个键一个键地发，页面自己要盯着输入过程时才用它，例如边打边给出候选的搜索框、"
            + "离开每个格子就检查的表单。",
        ["browser.fill.fillHow.option.fill"] = "一次填好",
        ["browser.fill.fillHow.option.type"] = "逐键输入",
        ["browser.fill.keyIntervalMs.label"] = "按键间隔",
        ["browser.fill.keyIntervalMs.hint"] = "两个键之间停多久，0 到 10000 毫秒。默认 30，让页面有时间跟上；"
            + "只有在「逐键输入」时才读它，页面仍嫌太快而漏掉按键时可以调大。",
        ["browser.fill.matchIndex.label"] = "第几个命中",
        ["browser.fill.narrow.label"] = "条件",
        ["browser.fill.narrow.hint"] = "要填写的那个元素" + NarrowHint,
        ["browser.fill.matchIndex.hint"] = PageMatchIndexHint("要填写的"),

        ["browser.readText.name"] = "读取网页文本",
        ["browser.readText.desc"] = "读取网页上某个元素的一部分、或整个页面的文本。",
        ["browser.readText.pageSelector.label"] = "选择器",
        ["browser.readText.pageSelector.hint"] = PageTargetHint + "要读取哪个元素，写法与「点击元素」相同。"
            + "一行都不写，也就是默认，读的是整个页面的文本。",
        ["browser.readText.readWhat.label"] = "读什么",
        ["browser.readText.readWhat.hint"] = "读元素的哪一部分。「显示的文字」是页面上看得见的那段字，"
            + "在没得选之前这一步读的就是它；「填写的值」是输入框、下拉框真正带着的值，密码框显示的是点、"
            + "带着的是密码，下拉框显示的是选项文字、带着的是它后面的值；「属性」是元素标记里的某一项，"
            + "比如链接指向的网址。",
        ["browser.readText.readWhat.option.text"] = "显示的文字",
        ["browser.readText.readWhat.option.value"] = "填写的值",
        ["browser.readText.readWhat.option.attribute"] = "属性",
        ["browser.readText.attribute.label"] = "属性名",
        ["browser.readText.attribute.hint"] = "读哪个属性，按页面标记里的写法写：链接的地址是 href，"
            + "图片的出处是 src，标记里写的值是 value。元素没有这个属性时读回来是空的，不算找不到。",
        ["browser.readText.matchIndex.label"] = "第几个命中",
        ["browser.readText.narrow.label"] = "条件",
        ["browser.readText.narrow.hint"] = "要读取的那个元素" + NarrowHint,
        ["browser.readText.matchIndex.hint"] = PageMatchIndexHint("要读取的"),

        ["browser.readAll.name"] = "读取网页多处文本",
        ["browser.readAll.desc"] = "把选择器认到的每个元素各读一条，组成一个列表。",
        ["browser.readAll.pageSelector.label"] = "选择器",
        ["browser.readAll.pageSelector.hint"] = PageTargetHint + "要读取哪些元素，写法与「点击元素」相同。"
            + "选择器认到几个就读几个，所以只认到一个时读到的也是一条。",
        ["browser.readAll.readWhat.label"] = "读什么",
        ["browser.readAll.readWhat.hint"] = "每个元素读它的哪一部分，与「读取文本」那一格相同：显示的文字、"
            + "填写的值，或者标记里的某一项属性。",
        ["browser.readAll.readWhat.option.text"] = "显示的文字",
        ["browser.readAll.readWhat.option.value"] = "填写的值",
        ["browser.readAll.readWhat.option.attribute"] = "属性",
        ["browser.readAll.attribute.label"] = "属性名",
        ["browser.readAll.attribute.hint"] = "读哪个属性，按页面标记里的写法写，例如 href、src、value。"
            + "元素没有这个属性时读回来是空的，不算找不到。",
        ["browser.readAll.matchIndex.label"] = "第几个命中",
        ["browser.readAll.narrow.label"] = "条件",
        ["browser.readAll.narrow.hint"] = "要读取的那些元素" + NarrowHint,
        ["browser.readAll.matchIndex.hint"] = "从第几个命中开始读：选择器可能同时对上多个元素，这里说从它们"
            + "中的第几个开始读，按在页面上出现的顺序从 1 数起，它后面的也照读，直到读满「最多几条」。"
            + "默认 1，也就是从第一个开始读整个列表。",
        ["browser.readAll.maxItems.label"] = "最多几条",
        ["browser.readAll.maxItems.hint"] = "最多读几条，1 到 10000。默认 100，与程序里其它读列表的地方"
            + "同一个上限，免得页面一边读一边变长时读不完。",

        ["browser.readTable.name"] = "读取网页表格",
        ["browser.readTable.desc"] = "把网页上的一个表格读成一行一条的表格。",
        ["browser.readTable.pageSelector.label"] = "选择器",
        ["browser.readTable.pageSelector.hint"] = PageTargetHint + "要读哪个表格，写法与「点击元素」相同。"
            + "默认写的是 table，也就是页面自己的表格元素。",
        ["browser.readTable.matchIndex.label"] = "第几个命中",
        ["browser.readTable.narrow.label"] = "条件",
        ["browser.readTable.narrow.hint"] = "要读取的那张表格" + NarrowHint,
        ["browser.readTable.matchIndex.hint"] = PageMatchIndexHint("要读取的"),
        ["browser.readTable.maxRows.label"] = "最多几行",
        ["browser.readTable.maxRows.hint"] = "最多读几行，1 到 10000。默认 100，与程序里其它读表格的地方"
            + "同一个上限。",

        ["browser.readPage.name"] = "读取页面信息",
        ["browser.readPage.desc"] = "读取当前页面在哪、叫什么名字。",

        ["browser.switchTab.name"] = "切换标签页",
        ["browser.switchTab.desc"] = "让后面的步骤改用浏览器里的另一个标签页。",
        ["browser.switchTab.tabHow.label"] = "哪个标签页",
        ["browser.switchTab.tabHow.hint"] = "后面的步骤在哪个标签页上操作，默认「最新打开的那个」。「最新打开的那个」是最后出现的页面，"
            + "点击后新开标签页时留下的就是它；标签页要等点击返回后一小会儿才到浏览器，所以这一步会等它几秒，"
            + "等不到会报错，而不是留在原地：在长得很像的站点上，留在原地是看不出问题的。",
        ["browser.switchTab.tabHow.option.newest"] = "最新打开的那个",
        ["browser.switchTab.tabHow.option.index"] = "第几个",
        ["browser.switchTab.tabHow.option.title"] = "按标题",
        ["browser.switchTab.tabHow.option.url"] = "按网址",
        ["browser.switchTab.tabIndex.label"] = "第几个标签页",
        ["browser.switchTab.tabIndex.hint"] = "从标签栏最左边数起，第一个是 1，范围为 1 到 50，默认 1，配合「第几个」使用。",
        ["browser.switchTab.tabMatch.label"] = "标题或网址里包含",
        ["browser.switchTab.tabMatch.hint"] = "标签页的标题或网址里要包含的文字，配合「按标题」「按网址」使用。",

        ["browser.closeTab.name"] = "关闭标签页",
        ["browser.closeTab.desc"] = "关闭浏览器当前所在的标签页，并转到另一个标签页。",

        ["browser.close.name"] = "关闭浏览器",
        ["browser.close.desc"] = "关闭工作流打开的浏览器。",

        ["browser.select.name"] = "选择网页下拉项",
        ["browser.select.desc"] = "在页面上的下拉框里选中一个选项。",
        ["browser.select.pageSelector.label"] = "选择器",
        ["browser.select.pageSelector.hint"] = PageTargetHint + "要操作哪个下拉框，写法与「点击元素」相同。",
        ["browser.select.optionValue.label"] = "选项",
        ["browser.select.optionValue.hint"] = "要选中哪个选项：值和可见文字正好是这段文字的那一个，或者"
            + "配合下面的「按序号」写选项的位置；整段按一个值读取，因此可以写变量或算式。",
        ["browser.select.by.label"] = "按什么选",
        ["browser.select.by.hint"] = "上面那格怎么匹配。「按值或文字」取第一个值和可见文字正好是"
            + "所写内容的选项；「按序号」取那个位置上的选项，从上往下数，第一个是 1。页面自己用"
            + "别的元素画出来的下拉框不属于这一类，那种要按人操作的方式点开再点选。",
        ["browser.select.by.option.value"] = "按值或文字",
        ["browser.select.by.option.index"] = "按序号",
        ["browser.select.matchIndex.label"] = "第几个命中",
        ["browser.select.narrow.label"] = "条件",
        ["browser.select.narrow.hint"] = "要选的那个下拉框" + NarrowHint,
        ["browser.select.matchIndex.hint"] = PageMatchIndexHint("要选中的"),

        ["browser.check.name"] = "勾选网页复选框",
        ["browser.check.desc"] = "把复选框或单选框留在勾上或没勾的状态。",
        ["browser.check.pageSelector.label"] = "选择器",
        ["browser.check.pageSelector.hint"] = PageTargetHint + "要让哪个框留在该状态，写法与「点击元素」相同。",
        ["browser.check.checked.label"] = "勾上",
        ["browser.check.checked.hint"] = "这个框最后是不是要勾上，默认勾上；关掉它表示把已经"
            + "勾上的框取消勾选。要求的状态与当前相同就什么都不做，不像点击那样把勾着的框点掉。",
        ["browser.check.matchIndex.label"] = "第几个命中",
        ["browser.check.narrow.label"] = "条件",
        ["browser.check.narrow.hint"] = "要勾选的那个方框" + NarrowHint,
        ["browser.check.matchIndex.hint"] = PageMatchIndexHint("要勾选或取消勾选的"),

        ["browser.hover.name"] = "悬停网页元素",
        ["browser.hover.desc"] = "把指针移到某个元素上并停在那里。",
        ["browser.hover.pageSelector.label"] = "选择器",
        ["browser.hover.pageSelector.hint"] = PageTargetHint + "要移到哪个元素上，写法与「点击元素」相同。"
            + "菜单、提示框、整排按钮都是这么出现的；这一步不点击任何元素。",
        ["browser.hover.matchIndex.label"] = "第几个命中",
        ["browser.hover.narrow.label"] = "条件",
        ["browser.hover.narrow.hint"] = "要把指针移上去的那个元素" + NarrowHint,
        ["browser.hover.matchIndex.hint"] = PageMatchIndexHint("要悬停的"),

        ["browser.press.name"] = "页面按键",
        ["browser.press.desc"] = "向页面里发送一个按键或一个组合键。",
        ["browser.press.pageSelector.label"] = "选择器",
        ["browser.press.pageSelector.hint"] = PageTargetHint + "发送按键前由哪个元素取得焦点，写法与"
            + "「点击元素」相同。一行都不写，也就是默认，把按键发给页面本身。",
        ["browser.press.keyChord.label"] = "按键",
        ["browser.press.keyChord.hint"] = "要发送哪个键：键盘选择器里列出的名字（Enter、Esc、F5、"
            + "Down），或者用「+」连起来的组合键（Ctrl+S）。键盘里没有的名字在运行前就会被拒绝。",
        ["browser.press.matchIndex.label"] = "第几个命中",
        ["browser.press.narrow.label"] = "条件",
        ["browser.press.narrow.hint"] = "接按键的那个元素" + NarrowHint,
        ["browser.press.matchIndex.hint"] = PageMatchIndexHint("按键前要取得焦点的"),

        ["browser.waitFor.name"] = "等待网页元素",
        ["browser.waitFor.desc"] = "等网页上的某个元素出现或消失。",
        ["browser.waitFor.pageSelector.label"] = "选择器",
        ["browser.waitFor.pageSelector.hint"] = PageTargetHint + "要等哪个元素，写法与「点击元素」相同。"
            + "页面自己去取内容时要用这一步，而不是固定停一会儿：状态一到，这一步立刻结束。"
            + "等多久由这一步设置里的「超时」说，默认 10000 毫秒。",
        ["browser.waitFor.elementState.label"] = "等到它",
        ["browser.waitFor.elementState.hint"] = "等哪一种状态。「可见」是接下来要点击某处时用的；"
            + "「不可见」用于等一个转圈的进度提示消失；「在页面上」等的是存在但可以没有大小的"
            + "元素；「不在页面上」等的是已经被拿掉的元素。",
        ["browser.waitFor.elementState.option.visible"] = "可见",
        ["browser.waitFor.elementState.option.hidden"] = "不可见",
        ["browser.waitFor.elementState.option.attached"] = "在页面上",
        ["browser.waitFor.elementState.option.detached"] = "不在页面上",
        ["browser.waitFor.matchIndex.label"] = "第几个命中",
        ["browser.waitFor.narrow.label"] = "条件",
        ["browser.waitFor.narrow.hint"] = "要等到的那个元素" + NarrowHint,
        ["browser.waitFor.matchIndex.hint"] = PageMatchIndexHint("要等的"),

        ["browser.exists.name"] = "网页元素是否存在",
        ["browser.exists.desc"] = "看一次网页上的元素是否处于指定状态。",
        ["browser.exists.pageSelector.label"] = "选择器",
        ["browser.exists.pageSelector.hint"] = PageTargetHint + "要查看哪个元素，写法与「点击元素」相同。",
        ["browser.exists.elementState.label"] = "查看状态",
        ["browser.exists.elementState.hint"] = "要判断元素处于哪一种状态：可见、不可见、在页面上或不在页面上。",
        ["browser.exists.elementState.option.visible"] = "可见",
        ["browser.exists.elementState.option.hidden"] = "不可见",
        ["browser.exists.elementState.option.attached"] = "在页面上",
        ["browser.exists.elementState.option.detached"] = "不在页面上",
        ["browser.exists.matchIndex.label"] = "第几个命中",
        ["browser.exists.matchIndex.hint"] = PageMatchIndexHint("要查看的"),
        ["browser.exists.narrow.label"] = "条件",
        ["browser.exists.narrow.hint"] = "要查看的那个元素" + NarrowHint,
        ["browser.exists.return.found.label"] = "状态是否符合",
        ["browser.exists.return.found.hint"] = "页面元素处于指定状态时为真。",
        ["browser.exists.returns.label"] = "要留下的结果",
        ["browser.exists.returns.hint"] = ReturnsHintText,

        ["browser.waitForUrl.name"] = "等待网址",
        ["browser.waitForUrl.desc"] = "等到浏览器当前页面转到某个网址。",
        ["browser.waitForUrl.urlMatch.label"] = "网址里含有",
        ["browser.waitForUrl.urlMatch.hint"] = "网址里要有这段文字才算等到。按一个值读取，变量或表达式都可以"
            + "写成它。点击之后要去的是另一个页面时，该等的是网址而不是元素：元素在点击到达的那一页上，"
            + "太早去找会找到正要离开的那一页上的同名元素。",
        ["browser.waitForUrl.urlHow.label"] = "比对方式",
        ["browser.waitForUrl.urlHow.hint"] = "当前网址与上面那格怎么比：包含（默认）、以…开头、以…结尾、"
            + "等于、正则匹配。默认的「包含」通常就够用，因为网址里真正说清是哪一页的那一段后面还跟着"
            + "查询串和锚点。认不出的词会停下这一步并说明，正则读不出来在开始等之前就报错。",
        ["browser.waitForUrl.urlHow.option.contains"] = "包含",
        ["browser.waitForUrl.urlHow.option.startsWith"] = "以…开头",
        ["browser.waitForUrl.urlHow.option.endsWith"] = "以…结尾",
        ["browser.waitForUrl.urlHow.option.equals"] = "等于",
        ["browser.waitForUrl.urlHow.option.regex"] = "正则匹配",

        ["browser.waitForLoad.name"] = "等待网页加载",
        ["browser.waitForLoad.desc"] = "等到页面加载到指定的那一步。",
        ["browser.waitForLoad.loadState.label"] = "等到",
        ["browser.waitForLoad.loadState.hint"] = "等到页面加载的哪一步。「加载完成」是默认，一次把内容全部画出来"
            + "的页面就停在这里；「文档就绪」是页面自身的脚本已执行完毕、文字已经在那里的时候，图片和样式表还没"
            + "到，只要文字时它更快；「网络空闲」是页面自己发起的请求都已经回来的时候，一次取一点的页面要用它，"
            + "它也是三档里最慢的，因为它要等到页面不再请求资源为止。",
        ["browser.waitForLoad.loadState.option.ready"] = "文档就绪",
        ["browser.waitForLoad.loadState.option.loaded"] = "加载完成",
        ["browser.waitForLoad.loadState.option.idle"] = "网络空闲",

        ["browser.scroll.name"] = "滚动页面",
        ["browser.scroll.desc"] = "滚动页面，使屏幕外的内容显示或加载。",
        ["browser.scroll.pageSelector.label"] = "选择器",
        ["browser.scroll.pageSelector.hint"] = PageTargetHint + "要把哪个元素滚到看得见，写法与「点击元素」相同；"
            + "只有「滚到元素」这一档要用它。一行都不写，也就是默认，滚的是页面本身，往下滚一屏。",
        ["browser.scroll.scrollHow.label"] = "怎么滚",
        ["browser.scroll.scrollHow.hint"] = "页面往哪儿滚。「往下滚一屏」是默认，一次一点加内容的页面就靠它一条条"
            + "走完；「滚到元素」要用上面那格写选择器，图片或数据等到快滚到才加载的页面靠它把内容要出来；"
            + "「到页面底部」直接跳到页面末尾，一直在往下加内容的页面要连用好几次；「到页面顶部」用于接下来"
            + "从头读一遍页面的步骤。",
        ["browser.scroll.scrollHow.option.screen"] = "往下滚一屏",
        ["browser.scroll.scrollHow.option.element"] = "滚到元素",
        ["browser.scroll.scrollHow.option.bottom"] = "到页面底部",
        ["browser.scroll.scrollHow.option.top"] = "到页面顶部",
        ["browser.scroll.matchIndex.label"] = "第几个命中",
        ["browser.scroll.narrow.label"] = "条件",
        ["browser.scroll.narrow.hint"] = "要滚到眼前的那个元素" + NarrowHint,
        ["browser.scroll.matchIndex.hint"] = PageMatchIndexHint("要滚到眼前的"),

        ["browser.download.name"] = "下载网页文件",
        ["browser.download.desc"] = "把页面接下来交出的文件保存到磁盘上。",
        ["browser.download.pageSelector.label"] = "选择器",
        ["browser.download.pageSelector.hint"] = PageTargetHint + "点哪个元素开始下载，写法与「点击元素」相同，"
            + "这一步代替你完成这次点击。一行都不写，也就是默认，等的是页面接下来自己开始的下载，"
            + "页面自身判断某个资源为文件时使用这一档。",
        ["browser.download.folder.label"] = "保存到",
        ["browser.download.folder.hint"] = "文件存到哪个文件夹；留空就是工作流文件所在的那个文件夹。按一个值读取，"
            + "变量或表达式都可以写成它。同名的文件会被覆盖，与别的程序里保存一次一样。",
        ["browser.download.matchIndex.label"] = "第几个命中",
        ["browser.download.narrow.label"] = "条件",
        ["browser.download.narrow.hint"] = "要点击以开始下载的那个元素" + NarrowHint,
        ["browser.download.matchIndex.hint"] = PageMatchIndexHint("要点击开始下载的"),

        ["browser.dialog.name"] = "回答网页对话框",
        ["browser.dialog.desc"] = "回答页面接下来弹出的对话框，把触发它的步骤包在里面。",
        ["browser.dialog.dialogHow.label"] = "怎么回答",
        ["browser.dialog.dialogHow.hint"] = "对话框是答应还是取消。想要接着往下走就答应，下面那格填的字也由它带过去；"
            + "想留在原处就取消。一个盒子里只有第一个对话框按这里说的回答，它之后弹出的按浏览器的默认处理，"
            + "也就是没人应答时的自动关掉。",
        ["browser.dialog.dialogHow.option.accept"] = "答应",
        ["browser.dialog.dialogHow.option.dismiss"] = "取消",
        ["browser.dialog.dialogText.label"] = "要输入的文字",
        ["browser.dialog.dialogText.hint"] = "要输入到对话框里的文字，例如页面在保存前问的文件名。留空也就是默认，"
            + "表示不作答；不问话的对话框用不到这一格。按一个值读取，变量或表达式都可以写成它。",
        ["browser.dialog.body.label"] = "会弹出对话框的步骤",
        ["browser.dialog.body.hint"] = "让对话框弹出来的那些步骤，例如点击那个会提问的按钮。它们之所以写在盒子"
            + "里，是因为对话框没人回答时页面就停在那里：触发它的那一步要等到被回答之后才会返回。",

        ["browser.evaluate.name"] = "执行网页脚本",
        ["browser.evaluate.desc"] = "在页面里执行一段 JavaScript，取回它的返回值。字符串原样返回；"
            + "数字、真假、列表与记录按 JSON 返回，可直接交给下一步（例如「浏览器打开」）。",
        ["browser.evaluate.script.label"] = "脚本",
        ["browser.evaluate.script.hint"] = "交给页面执行的脚本，写成函数，例如 () => document.title。"
            + "脚本在页面上下文中运行，可访问页面内的全局对象；return 的值就是这一步的结果。"
            + "其他动作没有覆盖的操作由它完成，代价是工作流依赖页面自身的实现。"
            + "写 {{变量名}} 的位置在运行前替换为该变量的值。",
        ["browser.evaluate.script.default"] =
            "// return 的值就是这一步的结果。\n"
            + "// return document.title; 读取页面标题。\n"
            + "// return { rows: 3, first: '甲' }; 返回一条记录，结果中仍是记录。\n"
            + "return document.querySelectorAll('a').length;\n",

        ["browser.upload.name"] = "上传网页文件",
        ["browser.upload.desc"] = "把文件交给页面上的文件选择框。",
        ["browser.upload.pageSelector.label"] = "选择器",
        ["browser.upload.pageSelector.hint"] = PageTargetHint + "要交给哪个文件选择框，写法与「点击元素」相同。",
        ["browser.upload.uploadFiles.label"] = "文件",
        ["browser.upload.uploadFiles.hint"] = "一行一个文件的路径，空行会被跳过；相对路径从工作流文件所在"
            + "的文件夹算起，与别的步骤里的路径同一条规则。浏览器的规矩是不许脚本告诉页面一个"
            + "路径，这一步是绕开这条规矩的唯一办法。",
        ["browser.upload.matchIndex.label"] = "第几个命中",
        ["browser.upload.narrow.label"] = "条件",
        ["browser.upload.narrow.hint"] = "要交给文件的那个文件框" + NarrowHint,
        ["browser.upload.matchIndex.hint"] = PageMatchIndexHint("要交给的"),

        // ------------------------------------------------------------------ script
        ["script.run.name"] = "运行脚本",
        ["script.run.desc"] = "运行一段命令、批处理、PowerShell 或 AutoHotkey 脚本，也可以交给机器上别的程序运行。",
        ["script.run.kind.label"] = "脚本类型",
        ["script.run.kind.hint"] = "这一段脚本交给谁运行。三种命令写法都先把正文写成批处理文件再交给 cmd.exe："
            + "第一种在命令执行完毕后保留窗口，以便查看输出；第二种在命令执行完毕时关闭窗口；第三种不显示窗口。"
            + "两种文件类型与 PowerShell、AutoHotkey 都不显示窗口；自选程序用于机器上装的其他解释器。默认 PowerShell。",
        ["script.run.kind.option.cmdKeep"] = "CMD命令(完成保留窗口)",
        ["script.run.kind.option.cmdClose"] = "CMD命令(完成后关闭窗口)",
        ["script.run.kind.option.cmdHidden"] = "CMD命令(隐藏命令行窗口)",
        ["script.run.kind.option.bat"] = "BAT批处理文件(.bat)",
        ["script.run.kind.option.cmdFile"] = "CMD批处理脚本(.cmd)",
        ["script.run.kind.option.ps1"] = "PowerShell脚本(.ps1)",
        ["script.run.kind.option.ahk"] = "AutoHotKey脚本(.ahk)",
        ["script.run.kind.option.custom"] = "自定义脚本类型",
        ["script.run.interpreter.label"] = "解释器命令行",
        ["script.run.interpreter.hint"] = "运行这段脚本的程序，它自己的开关写在前面，配合「自定义脚本类型」使用。脚本的路径会接在它后面，"
            + "与手打命令行时一样；路径里有空格时用引号括起来。",
        ["script.run.extension.label"] = "脚本后缀",
        ["script.run.extension.hint"] = "那个程序认识的脚本后缀，例如 dotnet-script 用 .csx、cscript 用 .vbs。只在「自定义脚本类型」时用得上。",
        ["script.run.encoding.label"] = "脚本文件编码",
        ["script.run.encoding.hint"] = "交给程序的那份脚本按什么编码写，默认「按这类脚本的习惯」。按习惯指批处理与命令用本机代码页、"
            + "PowerShell 与 AutoHotkey 带 BOM、自选程序用 UTF-8，各自都能正确读出中文；像 cscript 这种按系统代码页读文件的程序，要选 GBK。",
        ["script.run.encoding.option.auto"] = "按这类脚本的习惯",
        ["script.run.encoding.option.utf8"] = "UTF-8",
        ["script.run.encoding.option.utf8bom"] = "UTF-8 带 BOM",
        ["script.run.encoding.option.gbk"] = "GBK（中文）",
        ["script.run.encoding.option.utf16"] = "UTF-16",
        ["script.run.script.label"] = "脚本",
        ["script.run.script.hint"] = "脚本正文，交给上面那个程序运行。写 {{变量名}} 的地方会在运行前换成那个变量的值，这就是工作流的值传进脚本的方式；"
            + "脚本打印出来的内容在能回收的那几种类型上回到「输出」里。",
        ["script.run.scriptSource.label"] = "脚本来源",
        ["script.run.scriptSource.hint"] = "这一步执行什么：写在下面的一段脚本，还是这台机器上已有的一个脚本文件。"
            + "选文件时那个文件就地运行，它旁边读什么、里面 include 什么、它自己的目录是哪里都不变，"
            + "里面的 {{变量名}} 也不会替换。默认「写在下面」。",
        ["script.run.scriptSource.option.text"] = "写在下面",
        ["script.run.scriptSource.option.file"] = "一个脚本文件",
        ["script.run.scriptFile.label"] = "脚本文件",
        ["script.run.scriptFile.hint"] = "要运行的那个脚本文件，写它现在所在的位置；谁运行它由上面的「脚本类型」说了算，"
            + "不再看文件自己的后缀。写相对路径时从工作流文件所在的目录算起。要执行的是他人维护的脚本、"
            + "或者太长不方便写进步骤里的脚本时用它。",
        ["script.run.scriptArguments.label"] = "参数",
        ["script.run.scriptArguments.hint"] = "附加在脚本命令行后面的参数，其中的 {{变量名}} 也会替换成变量的值。默认留空，表示不传参数。",
        ["script.run.folder.label"] = "工作目录",
        ["script.run.folder.hint"] = "脚本在哪个目录中运行。默认留空，表示工作流所在的目录；该目录不存在时，改用鲸灵自身的工作目录。",
        ["script.run.sendsInput.label"] = "脚本会发键鼠",
        ["script.run.sendsInput.hint"] = "脚本自己会按键或点击时打开。它只用于设计期提示："
            + "脚本直接发出的输入鲸灵看不见，互斥发输入的门也拦不住它。默认关闭。",
        ["script.python.name"] = "运行 Python 脚本",
        ["script.python.desc"] = "运行一段 Python 脚本，运行期间脚本能读写工作流的变量、调用工作流的步骤。",
        ["script.python.script.label"] = "脚本",
        ["script.python.script.hint"] = "脚本本身。脚本打印的内容会逐行写进运行日志；运行期间工作流就在它旁边："
            + "WhaleGenie.GetProperty(\"名字\") 读一个工作流变量，SetProperty(\"名字\", 值) 写一个，"
            + "StepExecute(\"标识\") 执行本工作流中的某一步，Print(文字) 往运行日志写一行，"
            + "SetResult(值) 交回这一步要留下的结果。",
        ["script.python.script.default"] =
            "# 读一个工作流变量的值\n"
            + "# text = WhaleGenie.GetProperty(\"变量名\")\n\n"
            + "# 写一个工作流变量，后面的步骤读得到\n"
            + "# WhaleGenie.SetProperty(\"变量名\", 新值)\n\n"
            + "# 调用本工作流的某一步，写它的四字符标识\n"
            + "# WhaleGenie.StepExecute(\"a7k2\")\n\n"
            + "# 往运行日志写一行\n"
            + "WhaleGenie.Print(\"Hello World\")\n\n"
            + "# 交回这一步要留下的结果\n"
            + "# WhaleGenie.SetResult(text)\n",
        ["script.python.scriptArguments.label"] = "参数",
        ["script.python.scriptArguments.hint"] = "附加在脚本命令行后面的参数，脚本在 sys.argv 里读到它们，"
            + "与从命令行启动一个程序时一样。默认留空，表示不传参数。",
        ["script.python.python.label"] = "Python 命令",
        ["script.python.python.hint"] = "这一步用哪个 Python 运行，它自己的开关写在前面；路径里有空格时用引号括起来。"
            + "默认留空，表示用本机搜索路径上的 python。",
        ["script.python.folder.label"] = "工作目录",
        ["script.python.folder.hint"] = "脚本在哪个目录中运行。默认留空，表示工作流所在的目录；该目录不存在时，"
            + "改用鲸灵自身的工作目录。",
        ["script.python.sendsInput.label"] = "脚本会发键鼠",
        ["script.python.sendsInput.hint"] = "脚本自己会按键或点击时打开。它只用于设计期提示："
            + "脚本直接发出的输入鲸灵看不见，互斥发输入的门也拦不住它。默认关闭。",
        ["script.pip.name"] = "安装 PIP 包",
        ["script.pip.desc"] = "检查需要的 Python 包是否已安装，缺失的下载下来，使 Python 脚本能够 import 它们。",
        ["script.pip.packages.label"] = "包",
        ["script.pip.packages.hint"] = "Python 脚本要用到的包，一行一个，写法与 pip 一致：一个包名，"
            + "或者包名后面跟两个等号与版本号。以 # 开头的行会被跳过。包装在鲸灵自己的目录里，"
            + "不装进这台机器的 Python，每个 Python 脚本步骤都能 import 到它。",
        ["script.pip.python.label"] = "Python 命令",
        ["script.pip.python.hint"] = "用哪个 Python 的 pip 下载这些包，它自己的开关写在前面。"
            + "默认留空，表示用本机搜索路径上的 python。",
        ["script.csharp.name"] = "运行 C# 脚本",
        ["script.csharp.desc"] = "把一段 C# 编译后运行，运行期间脚本能读写工作流的变量、调用工作流的步骤。",
        ["script.csharp.script.label"] = "脚本",
        ["script.csharp.script.hint"] = "脚本本身。它在鲸灵自己的子进程里编译并运行，"
            + "所以脚本对自己做什么都伤不到工作流；运行期间工作流就在它旁边：__InjectedServices.DynamicObject 就是工作流，"
            + "GetProperty(\"名字\") 读一个工作流变量，SetProperty(\"名字\", 值) 写一个，"
            + "StepExecute(\"标识\") 执行本工作流中的某一步，SetResult(值) 交回这一步要留下的结果，"
            + "Console.WriteLine 写的内容逐行进运行日志。",
        ["script.csharp.script.default"] = """
            using System;

            class Program
            {
                static void Main()
                {
                    var WhaleGenie = __InjectedServices.DynamicObject;

                    //获取变量值
                    //dynamic text = WhaleGenie.GetProperty("变量名");

                    //设置变量值
                    //WhaleGenie.SetProperty("变量名", 新值);

                    //调用步骤功能
                    //WhaleGenie.StepExecute("a7k2");

                    //交回这一步要留下的结果
                    //WhaleGenie.SetResult(text);

                    //打印日志到控制台
                    Console.WriteLine("Hello World");
                }
            }
            """,
        ["script.csharp.scriptArguments.label"] = "参数",
        ["script.csharp.scriptArguments.hint"] = "附加在脚本命令行后面的参数，入口点从调用它时拿到的那个数组里读到它们。"
            + "默认留空，表示不传参数。",
        ["script.csharp.folder.label"] = "工作目录",
        ["script.csharp.folder.hint"] = "脚本在哪个目录中运行。默认留空，表示工作流所在的目录；该目录不存在时，"
            + "改用鲸灵自身的工作目录。",
        ["script.csharp.sendsInput.label"] = "脚本会发键鼠",
        ["script.csharp.sendsInput.hint"] = "脚本自己会按键或点击时打开。它只用于设计期提示："
            + "脚本直接发出的输入鲸灵看不见，互斥发输入的门也拦不住它。默认关闭。",
        ["script.ahk.name"] = "运行 AHK 脚本",
        ["script.ahk.desc"] = "运行一段 AutoHotkey v2 脚本，运行期间脚本能读写工作流的变量、调用工作流的步骤。",
        ["script.ahk.script.label"] = "脚本",
        ["script.ahk.script.hint"] = "脚本本身，按 AutoHotkey v2 写。脚本打印的内容会逐行写进运行日志；"
            + "运行期间工作流就在它旁边：GetProperty(\"名字\") 读一个工作流变量，SetProperty(\"名字\", 值) 写一个，"
            + "StepExecute(\"标识\") 执行本工作流中的某一步，Print(文字) 往运行日志写一行，"
            + "SetResult(值) 交回这一步要留下的结果。工作流里的列表与记录在这边是它们的 JSON 文字。",
        ["script.ahk.script.default"] =
            "; 读一个工作流变量的值\n"
            + "; variable := GetProperty(\"变量名\")\n\n"
            + "; 写一个工作流变量，后面的步骤读得到\n"
            + "; SetProperty(\"变量名\", \"新值\")\n\n"
            + "; 调用本工作流的某一步，写它的四字符标识\n"
            + "; StepExecute(\"a7k2\")\n\n"
            + "; 往运行日志写一行\n"
            + "Print(\"Hello World\")\n\n"
            + "; 交回这一步要留下的结果\n"
            + "; SetResult(\"结果\")\n",
        ["script.ahk.scriptArguments.label"] = "参数",
        ["script.ahk.scriptArguments.hint"] = "附加在脚本命令行后面的参数，脚本在 A_Args 里读到它们，"
            + "与从命令行启动一个程序时一样。默认留空，表示不传参数。",
        ["script.ahk.ahk.label"] = "AutoHotkey 命令",
        ["script.ahk.ahk.hint"] = "这一步用哪个 AutoHotkey 运行，它自己的开关写在前面；路径里有空格时用引号括起来。"
            + "默认留空，表示用这台机器上找到的那个 AutoHotkey。",
        ["script.ahk.folder.label"] = "工作目录",
        ["script.ahk.folder.hint"] = "脚本在哪个目录中运行。默认留空，表示工作流所在的目录；该目录不存在时，"
            + "改用鲸灵自身的工作目录。",
        ["script.ahk.sendsInput.label"] = "脚本会发键鼠",
        ["script.ahk.sendsInput.hint"] = "脚本自己会按键或点击时打开。它只用于设计期提示："
            + "脚本直接发出的输入鲸灵看不见，互斥发输入的门也拦不住它。默认关闭。",
        ["script.nuget.name"] = "下载 NuGet 包",
        ["script.nuget.desc"] = "检查需要的 NuGet 包是否已安装，缺失的连同其依赖包一起下载，"
            + "好让 C# 脚本能编译着用。",
        ["script.nuget.packages.label"] = "包",
        ["script.nuget.packages.hint"] = "C# 脚本要用到的包，一行一个：一个包名，或者包名后面隔一个空格跟上版本号。"
            + "只写包名取最新的稳定版。以 # 开头的行会被跳过。包下在鲸灵自己的目录里，"
            + "连带它们依赖的包，每个 C# 脚本都按此目录中的内容编译。",

        // ---------------------------------------------------------------- condition
        ["input.mouseClick.button.option.left"] = "左键",
        ["input.mouseClick.button.option.right"] = "右键",
        ["input.mouseClick.button.option.middle"] = "中键",
        ["input.mouseClick.button.option.back"] = "后退键",
        ["input.mouseClick.button.option.forward"] = "前进键",
        ["input.mouseDoubleClick.button.option.left"] = "左键",
        ["input.mouseDoubleClick.button.option.right"] = "右键",
        ["input.mouseDoubleClick.button.option.middle"] = "中键",
        ["input.mouseDoubleClick.button.option.back"] = "后退键",
        ["input.mouseDoubleClick.button.option.forward"] = "前进键",
        ["input.mouseDown.button.option.left"] = "左键",
        ["input.mouseDown.button.option.right"] = "右键",
        ["input.mouseDown.button.option.middle"] = "中键",
        ["input.mouseDown.button.option.back"] = "后退键",
        ["input.mouseDown.button.option.forward"] = "前进键",
        ["input.mouseUp.button.option.left"] = "左键",
        ["input.mouseUp.button.option.right"] = "右键",
        ["input.mouseUp.button.option.middle"] = "中键",
        ["input.mouseUp.button.option.back"] = "后退键",
        ["input.mouseUp.button.option.forward"] = "前进键",
        ["input.mouseDrag.button.option.left"] = "左键",
        ["input.mouseDrag.button.option.right"] = "右键",
        ["input.mouseDrag.button.option.middle"] = "中键",
        ["input.mouseDrag.button.option.back"] = "后退键",
        ["input.mouseDrag.button.option.forward"] = "前进键",
        ["vision.clickImage.button.option.left"] = "左键",
        ["vision.clickImage.button.option.right"] = "右键",
        ["vision.clickImage.button.option.middle"] = "中键",
        ["vision.clickImage.button.option.back"] = "后退键",
        ["vision.clickImage.button.option.forward"] = "前进键",
        ["ocr.clickText.button.option.left"] = "左键",
        ["ocr.clickText.button.option.right"] = "右键",
        ["ocr.clickText.button.option.middle"] = "中键",
        ["ocr.clickText.button.option.back"] = "后退键",
        ["ocr.clickText.button.option.forward"] = "前进键",
        ["uia.click.button.option.left"] = "左键",
        ["uia.click.button.option.right"] = "右键",
        ["uia.click.button.option.middle"] = "中键",
        ["uia.click.button.option.back"] = "后退键",
        ["uia.click.button.option.forward"] = "前进键",

        ["input.mouseScroll.direction.option.up"] = "向上",
        ["input.mouseScroll.direction.option.down"] = "向下",
        ["input.mouseScroll.direction.option.left"] = "向左",
        ["input.mouseScroll.direction.option.right"] = "向右",

        ["ocr.recognize.content.option.text"] = ContentAll,
        ["ocr.recognize.content.option.digits"] = ContentDigits,
        ["ocr.recognize.content.option.letters"] = ContentLetters,
        ["ocr.recognize.content.option.chinese"] = ContentChinese,
        ["ocr.recognize.content.option.lettersAndChinese"] = ContentLettersAndChinese,
        ["ocr.recognize.content.option.regex"] = ContentByPattern,
        ["ocr.findText.content.option.text"] = ContentAll,
        ["ocr.findText.content.option.digits"] = ContentDigits,
        ["ocr.findText.content.option.letters"] = ContentLetters,
        ["ocr.findText.content.option.chinese"] = ContentChinese,
        ["ocr.findText.content.option.lettersAndChinese"] = ContentLettersAndChinese,
        ["ocr.findText.content.option.regex"] = ContentByPattern,
        ["ocr.clickText.content.option.text"] = ContentAll,
        ["ocr.clickText.content.option.digits"] = ContentDigits,
        ["ocr.clickText.content.option.letters"] = ContentLetters,
        ["ocr.clickText.content.option.chinese"] = ContentChinese,
        ["ocr.clickText.content.option.lettersAndChinese"] = ContentLettersAndChinese,
        ["ocr.clickText.content.option.regex"] = ContentByPattern,
        ["ocr.recognize.preprocess.option.none"] = "原样",
        ["ocr.recognize.preprocess.option.greyscale"] = "灰度",
        ["ocr.recognize.preprocess.option.binarize"] = "黑白",
        ["ocr.recognize.preprocess.option.upscale"] = "放大两倍",
        ["ocr.recognize.preprocess.option.upscaleBinarize"] = "放大两倍并黑白",
        ["ocr.findText.preprocess.option.none"] = "原样",
        ["ocr.findText.preprocess.option.greyscale"] = "灰度",
        ["ocr.findText.preprocess.option.binarize"] = "黑白",
        ["ocr.findText.preprocess.option.upscale"] = "放大两倍",
        ["ocr.findText.preprocess.option.upscaleBinarize"] = "放大两倍并黑白",
        ["ocr.clickText.preprocess.option.none"] = "原样",
        ["ocr.clickText.preprocess.option.greyscale"] = "灰度",
        ["ocr.clickText.preprocess.option.binarize"] = "黑白",
        ["ocr.clickText.preprocess.option.upscale"] = "放大两倍",
        ["ocr.clickText.preprocess.option.upscaleBinarize"] = "放大两倍并黑白",

        ["ocr.findText.matchMode.option.contains"] = "包含",
        ["ocr.findText.matchMode.option.startsWith"] = "以…开头",
        ["ocr.findText.matchMode.option.endsWith"] = "以…结尾",
        ["ocr.findText.matchMode.option.equals"] = "等于",
        ["ocr.findText.matchMode.option.regex"] = "正则匹配",
        ["ocr.clickText.matchMode.option.contains"] = "包含",
        ["ocr.clickText.matchMode.option.startsWith"] = "以…开头",
        ["ocr.clickText.matchMode.option.endsWith"] = "以…结尾",
        ["ocr.clickText.matchMode.option.equals"] = "等于",
        ["ocr.clickText.matchMode.option.regex"] = "正则匹配",
        ["control.log.level.option.info"] = "信息",
        ["control.log.level.option.warn"] = "警告",
        ["control.log.level.option.error"] = "错误",
        ["control.log.level.option.debug"] = "调试",

        // control.ask
        ["control.ask.returns.label"] = "要留下的结果",
        ["control.ask.returns.hint"] = ReturnsHintText,

        // control.input
        ["control.input.returns.label"] = "要留下的结果",
        ["control.input.returns.hint"] = ReturnsHintText,

        // control.waitUntil
        ["control.waitUntil.return.elapsed.label"] = "用时",
        ["control.waitUntil.return.elapsed.hint"] = "这次等待实际花了多少毫秒，等到和超时都会写。",
        ["control.waitUntil.returns.label"] = "要留下的结果",
        ["control.waitUntil.returns.hint"] = ReturnsHintText,

        // control.while
        ["control.while.return.ended.label"] = "结束原因",
        ["control.while.return.ended.hint"] = "条件变假时为 condition，到最大轮数时为 limit，"
            + "在循环体里用 break 提前离开时为 break。",

        // control.repeat
        ["control.repeat.returns.label"] = "要留下的结果",
        ["control.repeat.returns.hint"] = ReturnsHintText,
        ["control.repeat.return.ended.label"] = "结束原因",
        ["control.repeat.return.ended.hint"] = "每一轮都执行完毕时为 count，用 break 提前离开时为 break。",

        // control.forEach
        ["control.forEach.returns.label"] = "要留下的结果",
        ["control.forEach.returns.hint"] = ReturnsHintText,
        ["control.forEach.return.ended.label"] = "结束原因",
        ["control.forEach.return.ended.hint"] = "列表走完时为 items，用 break 提前离开时为 break。",

        // control.for
        ["control.for.returns.label"] = "要留下的结果",
        ["control.for.returns.hint"] = ReturnsHintText,
        ["control.for.return.ended.label"] = "结束原因",
        ["control.for.return.ended.hint"] = "数到终点时为 range，用 break 提前离开时为 break。",

        // control.try
        ["control.try.return.error.label"] = "失败键",
        ["control.try.return.error.hint"] = "尝试结束时给出的失败键，可在条件里按它分支；没有失败时为空。",
        ["control.try.return.detail.label"] = "失败详情",
        ["control.try.return.detail.hint"] = "失败时引擎正在做什么；没有失败或没有更多说明时为空。",
        ["control.try.returns.label"] = "要留下的结果",
        ["control.try.returns.hint"] = ReturnsHintText,

        // file.readText
        ["file.readText.return.text.label"] = "文本",
        ["file.readText.return.text.hint"] = "整份文件作为一段文本。要逐行读就勾「行」结果。",
        ["file.readText.returns.label"] = "要留下的结果",
        ["file.readText.returns.hint"] = ReturnsHintText,

        // file.exists
        ["file.exists.return.exists.label"] = "存在",
        ["file.exists.return.exists.hint"] = "文件或文件夹在不在。",
        ["file.exists.returns.label"] = "要留下的结果",
        ["file.exists.returns.hint"] = ReturnsHintText,

        // file.path
        ["file.path.return.path.label"] = "路径",
        ["file.path.return.path.hint"] = "算出来的路径。",
        ["file.path.returns.label"] = "要留下的结果",
        ["file.path.returns.hint"] = ReturnsHintText,

        // file.listFiles
        ["file.listFiles.return.files.label"] = "文件",
        ["file.listFiles.return.files.hint"] = "收集到的文件完整路径。",
        ["file.listFiles.returns.label"] = "要留下的结果",
        ["file.listFiles.returns.hint"] = ReturnsHintText,

        // file.readJson
        ["file.readJson.return.value.label"] = "值",
        ["file.readJson.return.value.hint"] = "读到的值；取不到时为空。",
        ["file.readJson.returns.label"] = "要留下的结果",
        ["file.readJson.returns.hint"] = ReturnsHintText,

        // file.readCsv
        ["file.readCsv.return.rows.label"] = "行",
        ["file.readCsv.return.rows.hint"] = "读到的行，每行是一条记录：键就是表头那一行里的列名，用 field(行, \"金额\") 按名字取一个单元格；第一行不是表头时列名是 A、B、C。",
        ["file.readCsv.returns.label"] = "要留下的结果",
        ["file.readCsv.returns.hint"] = ReturnsHintText,

        // data.base64Encode
        ["data.base64Encode.return.encoded.label"] = "编码结果",
        ["data.base64Encode.return.encoded.hint"] = "写成 Base64 之后的文本。",
        ["data.base64Encode.returns.label"] = "要留下的结果",
        ["data.base64Encode.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，后面的步骤按名字取用。一个都不勾也可以，这一步就不留下任何结果。",

        // data.base64Decode
        ["data.base64Decode.return.decoded.label"] = "解码文本",
        ["data.base64Decode.return.decoded.hint"] = "Base64 里藏的文本，按 UTF-8 读出来。",
        ["data.base64Decode.returns.label"] = "要留下的结果",
        ["data.base64Decode.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，后面的步骤按名字取用。一个都不勾也可以，这一步就不留下任何结果。",

        // data.hash
        ["data.hash.return.digest.label"] = "校验和",
        ["data.hash.return.digest.hint"] = "用小写字母和数字写出来的校验和。",
        ["data.hash.returns.label"] = "要留下的结果",
        ["data.hash.returns.hint"] = ReturnsHintText,

        // clipboard.readText
        ["clipboard.readText.return.text.label"] = "文本",
        ["clipboard.readText.return.text.hint"] = "剪贴板上的文字。",
        ["clipboard.readText.returns.label"] = "要留下的结果",
        ["clipboard.readText.returns.hint"] = ReturnsHintText,

        // clipboard.readImage
        ["clipboard.readImage.return.image.label"] = "图片",
        ["clipboard.readImage.return.image.hint"] = "剪贴板上的图片，可以交给找图步骤在屏幕上找；它没有屏幕位置，所以没有坐标。",
        ["clipboard.readImage.returns.label"] = "要留下的结果",
        ["clipboard.readImage.returns.hint"] = ReturnsHintText,

        // clipboard.readFiles
        ["clipboard.readFiles.return.files.label"] = "文件",
        ["clipboard.readFiles.return.files.hint"] = "剪贴板上文件的完整路径；一个文件都没有时是空列表。",
        ["clipboard.readFiles.returns.label"] = "要留下的结果",
        ["clipboard.readFiles.returns.hint"] = ReturnsHintText,

        // clipboard.waitChange
        ["clipboard.waitChange.return.text.label"] = "文本",
        ["clipboard.waitChange.return.text.hint"] = "新复制上来的文字；只等待不保存时不用勾。",
        ["clipboard.waitChange.returns.label"] = "要留下的结果",
        ["clipboard.waitChange.returns.hint"] = ReturnsHintText,

        // clipboard.copy
        ["clipboard.copy.return.text.label"] = "文本",
        ["clipboard.copy.return.text.hint"] = "复制到剪贴板上的内容。",
        ["clipboard.copy.returns.label"] = "要留下的结果",
        ["clipboard.copy.returns.hint"] = ReturnsHintText,

        // process.start
        ["process.start.return.program.label"] = "程序",
        ["process.start.return.program.hint"] = "启动后的程序：id、process（程序名）、title（主窗口标题）、"
            + "handle（主窗口句柄）、how（按什么认它，这里是进程名）；窗口未出现时 title 为空、handle 为 0。"
            + "这条记录可以直接填进任何要「程序」或「窗口」的一格。",
        ["process.start.returns.label"] = "要留下的结果",
        ["process.start.returns.hint"] = ReturnsHintText,

        // process.waitFor
        ["process.waitFor.return.process.label"] = "进程号",
        ["process.waitFor.return.process.hint"] = "出现的那个程序的编号。",
        ["process.waitFor.returns.label"] = "要留下的结果",
        ["process.waitFor.returns.hint"] = ReturnsHintText,

        // process.waitExit
        ["process.waitExit.return.exitCode.label"] = "退出码",
        ["process.waitExit.return.exitCode.hint"] = "结束时返回的代码，0 通常表示正常。",
        ["process.waitExit.returns.label"] = "要留下的结果",
        ["process.waitExit.returns.hint"] = ReturnsHintText,

        // process.exists
        ["process.exists.return.running.label"] = "在运行",
        ["process.exists.return.running.hint"] = "程序在不在运行。",
        ["process.exists.returns.label"] = "要留下的结果",
        ["process.exists.returns.hint"] = ReturnsHintText,

        // process.list
        ["process.list.return.processes.label"] = "进程列表",
        ["process.list.return.processes.hint"] = "正在运行的程序的名称。",
        ["process.list.returns.label"] = "要留下的结果",
        ["process.list.returns.hint"] = ReturnsHintText,

        // process.info
        ["process.info.return.program.label"] = "程序",
        ["process.info.return.program.hint"] =
            "这个程序，一条记录：「info」（程序所在的文件，Windows 不肯说时为空）、「id」（进程号）、"
            + "「name」（名称）、「memoryMb」（占用的内存，单位是兆字节）、「cpuSeconds」（累计用掉的处理器"
            + "时间，单位是秒）。取其中一项用 field(变量, \"id\")。",
        ["process.info.returns.label"] = "要留下的结果",
        ["process.info.returns.hint"] = ReturnsHintText,

        // process.kill
        ["process.kill.return.stopped.label"] = "已结束",
        ["process.kill.return.stopped.hint"] = "一共关掉了几个程序。",
        ["process.kill.returns.label"] = "要留下的结果",
        ["process.kill.returns.hint"] = ReturnsHintText,

        // command.run
        ["command.run.return.output.label"] = "输出",
        ["command.run.return.output.hint"] = "命令打印到标准输出的内容。",
        ["command.run.return.error.label"] = "错误输出",
        ["command.run.return.error.hint"] = "命令打印到错误流的内容。",
        ["command.run.return.exitCode.label"] = "退出码",
        ["command.run.return.exitCode.hint"] = "命令结束时返回的代码，0 通常表示成功。",
        ["command.run.returns.label"] = "要留下的结果",
        ["command.run.returns.hint"] = ReturnsHintText,

        // system.info
        ["system.info.return.value.label"] = "值",
        ["system.info.return.value.hint"] = "读到的这项系统信息。",
        ["system.info.returns.label"] = "要留下的结果",
        ["system.info.returns.hint"] = ReturnsHintText,

        // system.environment
        ["system.setEnvironment.return.value.label"] = "值",
        ["system.setEnvironment.return.value.hint"] = "写完之后从机器读回来的内容。",
        ["system.setEnvironment.returns.label"] = "要留下的结果",
        ["system.setEnvironment.returns.hint"] = ReturnsHintText,
        ["system.readRegistry.return.value.label"] = "值",
        ["system.readRegistry.return.value.hint"] = "这个值的内容；键或值不存在时为空。",
        ["system.readRegistry.returns.label"] = "要留下的结果",
        ["system.readRegistry.returns.hint"] = ReturnsHintText,
        ["system.writeRegistry.return.value.label"] = "值",
        ["system.writeRegistry.return.value.hint"] = "写完之后从注册表读回来的内容。",
        ["system.writeRegistry.returns.label"] = "要留下的结果",
        ["system.writeRegistry.returns.hint"] = ReturnsHintText,
        ["system.environment.return.value.label"] = "值",
        ["system.environment.return.value.hint"] = "环境变量的内容；没有设置时为空。",
        ["system.environment.returns.label"] = "要留下的结果",
        ["system.environment.returns.hint"] = ReturnsHintText,

        // system.volume
        ["system.volume.return.volume.label"] = "音量",
        ["system.volume.return.volume.hint"] = "机器最后停在的音量，0 到 100；只执行静音的步骤也会报它停在哪一级。",
        ["system.volume.returns.label"] = "要留下的结果",
        ["system.volume.returns.hint"] = ReturnsHintText,

        // system.ime
        ["system.ime.return.ime.label"] = "输入法",
        ["system.ime.return.ime.hint"] = "正在使用的键盘布局，或者可以切换过去的布局列表。",
        ["system.ime.returns.label"] = "要留下的结果",
        ["system.ime.returns.hint"] = ReturnsHintText,

        // system.brightness
        ["system.brightness.return.brightness.label"] = "亮度",
        ["system.brightness.return.brightness.hint"] = "屏幕最后停在的亮度，0 到 100。",
        ["system.brightness.returns.label"] = "要留下的结果",
        ["system.brightness.returns.hint"] = ReturnsHintText,

        // window.exists
        ["window.exists.return.found.label"] = "找到",
        ["window.exists.return.found.hint"] = "有匹配的窗口开着时为真。",
        ["window.exists.returns.label"] = "要留下的结果",
        ["window.exists.returns.hint"] = ReturnsHintText,

        // window.waitFor
        ["window.waitFor.return.title.label"] = "标题",
        ["window.waitFor.return.title.hint"] = "窗口标题栏上的文字。",
        ["window.waitFor.returns.label"] = "要留下的结果",
        ["window.waitFor.returns.hint"] = ReturnsHintText,

        // window.list
        ["window.list.return.windows.label"] = "窗口列表",
        ["window.list.return.windows.hint"] =
            "匹配到的窗口，一个窗口一条记录，按系统列出的顺序排。同名窗口是两个窗口，各占一条。每条记录与"
            + "window.info 给的那一条同形（少一个客户区）：「title」（标题）、「handle」（句柄，标题相同时"
            + "用它区分）、「minimized」「maximized」（是否收进任务栏、是否铺满屏幕）、「x」「y」（窗口"
            + "矩形的中心，也就是动作要点的那一点）、「left」「top」"
            + "「width」「height」（矩形四个数）与「box」（同一个矩形，写成 左,上,宽,高，填进搜索区域那一"
            + "行的变量格里，下一步就在那个窗口里找），再加上「process」（程序名，不含 .exe）与「class」"
            + "（窗口类名，说明窗口的种类而不是里面的文档，记事本改了名也还是 Notepad），这两格要勾上"
            + "「每个窗口都读程序名与类名（慢）」才有，没读的留空。读其中一条的一个字段用 "
            + "field(get(变量, 0), \"title\")，逐个走一遍用 forEach。",
        ["window.list.returns.label"] = "要留下的结果",
        ["window.list.returns.hint"] = ReturnsHintText,

        // window.info
        ["window.info.return.window.label"] = "窗口",
        ["window.info.return.window.hint"] =
            "这个窗口，一条记录（与窗口列表里的一条同形，另加一个客户区）：「title」（标题）、「process」"
            + "（程序名，不含 .exe，也就是按进程名筛选时比较的那一项）、「class」（窗口类名，例如 Notepad，"
            + "说明的是窗口的种类而不是里面的文档）、「handle」（句柄，标题相同时用它区分）、「minimized」"
            + "「maximized」（是否收进任务栏、是否铺满屏幕）、「x」「y」（窗口矩形的中心，也就是动作要点"
            + "的那一点）、「left」「top」「width」「height」（矩形四个"
            + "数）、「box」（同一个矩形，写成 左,上,宽,高，整条记录直接填进搜索区域那一行的变量格即可看同一"
            + "块）与「clientBox」（窗口边框以内、标题栏以下的那一块，写成 左,上,宽,高，识别方式选「窗口客户"
            + "区」的这一步看的就是它）。取其中一项用 field(变量, \"left\")。给的是窗口被看见的那个矩形："
            + "Windows 留着用来拉伸的那圈边框不画出来也不算，最大化的窗口按它在屏幕上的样子量。",
        ["window.info.returns.label"] = "要留下的结果",
        ["window.info.returns.hint"] = ReturnsHintText,

        // vision.capture
        ["vision.capture.return.image.label"] = "图片",
        ["vision.capture.return.image.hint"] = "截到的图片，可以拿去搜索，也可以写进文件。",
        ["vision.capture.return.place.label"] = "位置",
        ["vision.capture.return.place.hint"] =
            "截到的那块在哪里，一条记录：「x」「y」（这块画面的中心，也就是动作要点的那一点）、「left」"
            + "「top」（左上角在屏幕上的位置，单位是屏幕像素，和搜索区域"
            + "的「左上角 X」「左上角 Y」同一个口径）、「width」「height」（大小，单位是像素；给的是图片自己"
            + "的大小，贴着屏幕边缘截时可能比要的小）、「box」（整块写成 左,上,宽,高，填进搜索区域那一行的"
            + "变量格即可看同一块）。取其中一项用 field(变量, \"left\")。",
        ["vision.capture.returns.label"] = "要留下的结果",
        ["vision.capture.returns.hint"] = ReturnsHintText,

        // vision.captureWindow
        ["vision.captureWindow.return.image.label"] = "图片",
        ["vision.captureWindow.return.image.hint"] = "截到的整窗图片，连标题栏一起。",
        ["vision.captureWindow.return.place.label"] = "位置",
        ["vision.captureWindow.return.place.hint"] =
            "窗口在哪里，一条记录：「x」「y」（窗口矩形的中心，也就是动作要点的那一点）、「left」「top」"
            + "（窗口左上角在屏幕上的位置，单位是屏幕像素）、「width」"
            + "「height」（窗口的大小，单位是像素）、「box」（整块写成 左,上,宽,高，填进搜索区域那一行的"
            + "变量格即可在窗口里找）。取其中一项用 field(变量, \"left\")。",
        ["vision.captureWindow.returns.label"] = "要留下的结果",
        ["vision.captureWindow.returns.hint"] = ReturnsHintText,

        // vision.findImage
        ["vision.findImage.returns.label"] = "要留下的结果",
        ["vision.findImage.returns.hint"] = ReturnsHintText,

        // vision.waitImage
        ["vision.waitImage.return.match.label"] = HitRecordLabel,
        ["vision.waitImage.return.match.hint"] = HitRecordHintImage,
        ["vision.waitImage.return.every.label"] = EveryHitLabel,
        ["vision.waitImage.return.every.hint"] = EveryHitHint,
        ["vision.waitImage.returns.label"] = "要留下的结果",
        ["vision.waitImage.returns.hint"] = ReturnsHintText,

        // vision.clickImage
        ["vision.clickImage.return.match.label"] = HitRecordLabel,
        ["vision.clickImage.return.match.hint"] = HitRecordHintImage,
        ["vision.clickImage.return.every.label"] = EveryHitLabel,
        ["vision.clickImage.return.every.hint"] = EveryHitHint,
        ["vision.clickImage.returns.label"] = "要留下的结果",
        ["vision.clickImage.returns.hint"] = ReturnsHintText,

        // vision.getPixel
        ["vision.getPixel.return.color.label"] = "颜色",
        ["vision.getPixel.return.color.hint"] = "这个像素的颜色，写成 #RRGGBB 的文本；同一颜色的数字写法在「颜色数值」里。",
        ["vision.getPixel.returns.label"] = "要留下的结果",
        ["vision.getPixel.returns.hint"] = ReturnsHintText,

        // vision.findColor
        ["vision.findColor.return.coverage.label"] = "占比 %",
        ["vision.findColor.return.coverage.hint"] =
            "整个搜索区域里有多少比例是那个颜色，0–100 保留一位小数，多行区域合起来算一个。"
            + "找没找到都会写，所以占比不够时能读出来看差多少。",
        ["vision.findColor.returns.label"] = "要留下的结果",
        ["vision.findColor.returns.hint"] = ReturnsHintText,

        // ocr.recognize
        ["ocr.recognize.return.text.label"] = "文本",
        ["ocr.recognize.return.text.hint"] = "识别出来的文字。",
        ["ocr.recognize.return.table.label"] = "表格",
        ["ocr.recognize.return.table.hint"] = "把内容按行列留成表格，每项是一条记录，键是格子的列号"
            + "（A、B、C），与没有表头的文件同一套叫法；只有勾上“按表格读”才有。",
        ["ocr.recognize.returns.label"] = "要留下的结果",
        ["ocr.recognize.returns.hint"] = ReturnsHintText,

        // ocr.findText
        ["ocr.findText.returns.label"] = "要留下的结果",
        ["ocr.findText.returns.hint"] = ReturnsHintText,

        // ocr.clickText
        ["ocr.clickText.return.match.label"] = HitRecordLabel,
        ["ocr.clickText.return.match.hint"] = HitRecordHintText,
        ["ocr.clickText.return.every.label"] = EveryHitLabel,
        ["ocr.clickText.return.every.hint"] = EveryHitHint,
        ["ocr.clickText.returns.label"] = "要留下的结果",
        ["ocr.clickText.returns.hint"] = ReturnsHintText,

        // uia.exists
        ["uia.exists.return.exists.label"] = "存在",
        ["uia.exists.return.exists.hint"] = "元素在不在。",
        ["uia.exists.returns.label"] = "要留下的结果",
        ["uia.exists.returns.hint"] = ReturnsHintText,

        // uia.find
        ["uia.find.returns.label"] = "要留下的结果",
        ["uia.find.returns.hint"] = ReturnsHintText,

        // uia.read
        ["uia.read.returns.label"] = "要留下的结果",
        ["uia.read.returns.hint"] = ReturnsHintText,

        // uia.readTable
        ["uia.readTable.return.table.label"] = "表格",
        ["uia.readTable.return.table.hint"] = "读到的行，每行是一条记录：键就是表格列标题那一行写的"
            + "列名，用 field(get(变量, 0), \"金额\") 按名字取一个单元格；没有列标题时列名是 A、B、C，"
            + "列名为空或与前面重名的列也用它的列号。",
        ["uia.readTable.returns.label"] = "要留下的结果",
        ["uia.readTable.returns.hint"] = ReturnsHintText,

        // browser.readText
        ["browser.readText.return.text.label"] = "文本",
        ["browser.readText.return.text.hint"] = "读到的内容：元素显示的文字、它带着的值，或者它的某个"
            + "属性。",
        ["browser.readText.returns.label"] = "要留下的结果",
        ["browser.readText.returns.hint"] = ReturnsHintText,

        // browser.readAll
        ["browser.readAll.return.items.label"] = "列表",
        ["browser.readAll.return.items.hint"] = "读到的全部内容，一条一项，按它们在页面上出现的顺序排列。"
            + "用 forEach 逐条走，或用 count() 数一数。",
        ["browser.readAll.returns.label"] = "要留下的结果",
        ["browser.readAll.returns.hint"] = ReturnsHintText,

        // browser.readTable
        ["browser.readTable.return.table.label"] = "表格",
        ["browser.readTable.return.table.hint"] = "读到的行，每行是一条记录：键就是表格列标题那一行写的"
            + "列名。页面把列名写在 thead 或第一行的 th 里才算列标题，否则列名是 A、B、C；"
            + "用 field(get(变量, 0), \"金额\") 按名字取一个单元格。",
        ["browser.readTable.returns.label"] = "要留下的结果",
        ["browser.readTable.returns.hint"] = ReturnsHintText,

        // browser.readPage
        ["browser.readPage.return.url.label"] = "网址",
        ["browser.readPage.return.url.hint"] = "当前页面的地址，用来判断点击之后浏览器停在哪一页。",
        ["browser.readPage.return.title.label"] = "标题",
        ["browser.readPage.return.title.hint"] = "当前页面自己写的名字，也就是标签页上显示的那段字。",
        ["browser.readPage.returns.label"] = "要留下的结果",
        ["browser.readPage.returns.hint"] = ReturnsHintText,

        // browser.download
        ["browser.download.return.path.label"] = "保存为",
        ["browser.download.return.path.hint"] = "文件保存到了哪里，路径按程序读路径的规矩写；"
            + "把它交给后面的步骤，就会存在同一个地方。",
        ["browser.download.return.name.label"] = "文件名",
        ["browser.download.return.name.hint"] = "页面给这个文件起的名字。",
        ["browser.download.returns.label"] = "要留下的结果",
        ["browser.download.returns.hint"] = ReturnsHintText,

        // browser.dialog
        ["browser.dialog.return.message.label"] = "说了什么",
        ["browser.dialog.return.message.hint"] = "被回答的对话框的文本，例如页面在继续之前给出的提示。",
        ["browser.dialog.returns.label"] = "要留下的结果",
        ["browser.dialog.returns.hint"] = ReturnsHintText,

        // browser.evaluate
        ["browser.evaluate.return.result.label"] = "结果",
        ["browser.evaluate.return.result.hint"] = "脚本的返回值。字符串原样；数字、真假、列表与记录按 JSON。"
            + "记录用 field() 取其中一项。脚本没有返回值时为空。",
        ["browser.evaluate.returns.label"] = "要留下的结果",
        ["browser.evaluate.returns.hint"] = ReturnsHintText,

        // script.run
        ["script.run.return.output.label"] = "输出",
        ["script.run.return.output.hint"] = "脚本打印的内容，去掉了前后的空行。只有不显示窗口的类型收得到；"
            + "在窗口中执行的命令将输出写到该窗口，这一项是空的。",
        ["script.run.return.error.label"] = "错误消息",
        ["script.run.return.error.hint"] = "脚本在错误输出上写的内容，或解释器自己报的错。脚本正常结束时为空；"
            + "在窗口中执行的命令没有可写入的位置，这一项也是空的。",
        ["script.run.return.success.label"] = "是否执行成功",
        ["script.run.return.success.hint"] = "脚本以退出码 0 结束为真，否则为假。退出码不是 0 时这一步也会判失败，"
            + "所以这一项是在失败策略放行之后读的。",
        ["script.run.return.exitCode.label"] = "退出码",
        ["script.run.return.exitCode.hint"] = "脚本结束时返回的代码，0 通常表示顺利跑完。单独拿出来，是因为脚本常用不同的代码表示不同的意思：3 可以是「今天没有要做的事」，不是失败；失败规则放行之后，后面的步骤就可以按它分支。",
        ["script.run.returns.label"] = "要留下的结果",
        ["script.run.returns.hint"] = ReturnsHintText,

        // script.python
        ["script.python.return.value.label"] = "返回值",
        ["script.python.return.value.hint"] = "脚本用 WhaleGenie.SetResult 交回的那个值，原样保留："
            + "数字、文字、真假、列表，或者一条带字段的记录。脚本没交过就是空的。",
        ["script.python.return.error.label"] = "错误消息",
        ["script.python.return.error.hint"] = "脚本在错误输出上写的内容，Python 报的错就写在这里，"
            + "带着出错的行号。脚本顺利执行完毕时为空。",
        ["script.python.return.success.label"] = "是否执行成功",
        ["script.python.return.success.hint"] = "脚本无错误并执行完毕为真，否则为假。脚本失败时这一步也会判失败，"
            + "所以这一项是在失败策略放行之后读的。",
        ["script.python.return.exitCode.label"] = "退出码",
        ["script.python.return.exitCode.hint"] = "脚本结束时返回的代码，0 通常表示顺利跑完。单独拿出来，是因为脚本常用不同的代码表示不同的意思：3 可以是「今天没有要做的事」，不是失败；失败规则放行之后，后面的步骤就可以按它分支。",
        ["script.python.returns.label"] = "要留下的结果",
        ["script.python.returns.hint"] = ReturnsHintText,

        // script.pip
        ["script.pip.return.packages.label"] = "装上的包",
        ["script.pip.return.packages.hint"] = "这一次真的装进去的包，一项一个。要的包都已经在时这一项为空。",
        ["script.pip.return.error.label"] = "错误消息",
        ["script.pip.return.error.hint"] = "pip 没能做成这件事时写在错误输出上的内容。顺利时为空。",
        ["script.pip.return.success.label"] = "是否执行成功",
        ["script.pip.return.success.hint"] = "pip 顺利结束为真，否则为假；失败时这一步也会判失败。",
        ["script.pip.return.exitCode.label"] = "退出码",
        ["script.pip.return.exitCode.hint"] = "安装结束时返回的代码，0 表示全都装上了。装了一半时它可以指出是哪一步出的问题。",
        ["script.pip.returns.label"] = "要留下的结果",
        ["script.pip.returns.hint"] = ReturnsHintText,

        // script.csharp
        ["script.csharp.return.value.label"] = "返回值",
        ["script.csharp.return.value.hint"] = "脚本用 WhaleGenie.SetResult 交回的那个值，原样保留："
            + "数字、文字、真假、列表，或者一条带字段的记录。脚本没交过就是空的。",
        ["script.csharp.return.error.label"] = "错误消息",
        ["script.csharp.return.error.hint"] = "编译失败时的编译器输出，或者运行中出现的错误，"
            + "都带着出错的行号。脚本顺利执行完毕时为空。",
        ["script.csharp.return.success.label"] = "是否执行成功",
        ["script.csharp.return.success.hint"] = "脚本编译通过并执行完毕为真，否则为假。脚本失败时这一步也会判失败，"
            + "所以这一项是在失败策略放行之后读的。",
        ["script.csharp.return.exitCode.label"] = "退出码",
        ["script.csharp.return.exitCode.hint"] = "脚本结束时返回的代码，0 通常表示顺利跑完。单独拿出来，是因为脚本常用不同的代码表示不同的意思：3 可以是「今天没有要做的事」，不是失败；失败规则放行之后，后面的步骤就可以按它分支。",
        ["script.csharp.returns.label"] = "要留下的结果",
        ["script.csharp.returns.hint"] = ReturnsHintText,

        // script.ahk
        ["script.ahk.return.value.label"] = "返回值",
        ["script.ahk.return.value.hint"] = "脚本用 SetResult 交回的那个值，原样保留：数字、文字、真假、列表，"
            + "或者一条带字段的记录。脚本没交过就是空的。",
        ["script.ahk.return.error.label"] = "错误消息",
        ["script.ahk.return.error.hint"] = "脚本在错误输出上写的内容，AutoHotkey 报的错就写在这里，"
            + "带着出错的行号。脚本顺利执行完毕时为空。",
        ["script.ahk.return.success.label"] = "是否执行成功",
        ["script.ahk.return.success.hint"] = "脚本无错误并执行完毕为真，否则为假。脚本失败时这一步也会判失败，"
            + "所以这一项是在失败策略放行之后读的。",
        ["script.ahk.return.exitCode.label"] = "退出码",
        ["script.ahk.return.exitCode.hint"] = "脚本结束时返回的代码，0 通常表示顺利跑完。单独拿出来，是因为脚本常用不同的代码表示不同的意思：3 可以是「今天没有要做的事」，不是失败；失败规则放行之后，后面的步骤就可以按它分支。",
        ["script.ahk.returns.label"] = "要留下的结果",
        ["script.ahk.returns.hint"] = ReturnsHintText,

        // script.nuget
        ["script.nuget.return.packages.label"] = "下载的包",
        ["script.nuget.return.packages.hint"] = "这一次真的下下来的包，一项一个，连着取到的是哪个版本。"
            + "要的包都已经在时这一项为空。",
        ["script.nuget.return.error.label"] = "错误消息",
        ["script.nuget.return.error.hint"] = "包没能下下来时说清是哪一处：找不到这个包、连不上源，"
            + "或者 NuGet 自己报的错。顺利时为空。",
        ["script.nuget.return.success.label"] = "是否执行成功",
        ["script.nuget.return.success.hint"] = "要的包都就绪为真，否则为假；失败时这一步也会判失败。",
        ["script.nuget.return.exitCode.label"] = "退出码",
        ["script.nuget.return.exitCode.hint"] = "安装结束时返回的代码，0 表示全都装上了。",
        ["script.nuget.returns.label"] = "要留下的结果",
        ["script.nuget.returns.hint"] = ReturnsHintText,

        // vision.waitImage

        // vision.clickImage

        ["vision.findImage.return.window.label"] = "来源窗口",
        ["vision.findImage.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.findImage.return.method.label"] = "取画面方式",
        ["vision.findImage.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.waitImage.return.window.label"] = "来源窗口",
        ["vision.waitImage.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.waitImage.return.method.label"] = "取画面方式",
        ["vision.waitImage.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.clickImage.return.window.label"] = "来源窗口",
        ["vision.clickImage.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.clickImage.return.method.label"] = "取画面方式",
        ["vision.clickImage.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.findColor.return.window.label"] = "来源窗口",
        ["vision.findColor.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.findColor.return.method.label"] = "取画面方式",
        ["vision.findColor.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.findColors.return.window.label"] = "来源窗口",
        ["vision.findColors.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.findColors.return.method.label"] = "取画面方式",
        ["vision.findColors.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.detect.return.window.label"] = "来源窗口",
        ["vision.detect.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.detect.return.method.label"] = "取画面方式",
        ["vision.detect.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.waitDetect.return.window.label"] = "来源窗口",
        ["vision.waitDetect.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.waitDetect.return.method.label"] = "取画面方式",
        ["vision.waitDetect.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.clickDetect.return.window.label"] = "来源窗口",
        ["vision.clickDetect.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.clickDetect.return.method.label"] = "取画面方式",
        ["vision.clickDetect.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["ocr.findText.return.window.label"] = "来源窗口",
        ["ocr.findText.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["ocr.findText.return.method.label"] = "取画面方式",
        ["ocr.findText.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["ocr.clickText.return.window.label"] = "来源窗口",
        ["ocr.clickText.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["ocr.clickText.return.method.label"] = "取画面方式",
        ["ocr.clickText.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["uia.find.return.window.label"] = "来源窗口",
        ["uia.find.return.window.hint"] = "元素找到时所在的窗口；没写窗口规则时是最前面的窗口。",
        ["vision.capture.return.window.label"] = "来源窗口",
        ["vision.capture.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.capture.return.method.label"] = "取画面方式",
        ["vision.capture.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["vision.captureWindow.return.window.label"] = "来源窗口",
        ["vision.captureWindow.return.window.hint"] = "画面取自哪个窗口；直接从屏幕读取时为空。",
        ["vision.captureWindow.return.method.label"] = "取画面方式",
        ["vision.captureWindow.return.method.hint"] = "这一步用哪种方式取的画面，例如 graphicsCapture、gdi、printWindow；没有取画面时为空。",
        ["input.keyPress.window.label"] = "窗口",
        ["input.keyPress.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.keyDown.window.label"] = "窗口",
        ["input.keyDown.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.keyUp.window.label"] = "窗口",
        ["input.keyUp.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.hotkey.window.label"] = "窗口",
        ["input.hotkey.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.keySequence.window.label"] = "窗口",
        ["input.keySequence.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.typeText.window.label"] = "窗口",
        ["input.typeText.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseMove.window.label"] = "窗口",
        ["input.mouseMove.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseMove.return.screenPoint.label"] = "屏幕坐标点",
        ["input.mouseMove.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["input.mouseMove.return.windowPoint.label"] = "窗口坐标点",
        ["input.mouseMove.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["input.mouseMoveRelative.return.screenPoint.label"] = "屏幕坐标点",
        ["input.mouseMoveRelative.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["input.mouseClick.window.label"] = "窗口",
        ["input.mouseClick.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseClick.return.screenPoint.label"] = "屏幕坐标点",
        ["input.mouseClick.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["input.mouseClick.return.windowPoint.label"] = "窗口坐标点",
        ["input.mouseClick.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["input.mouseDoubleClick.window.label"] = "窗口",
        ["input.mouseDoubleClick.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseDoubleClick.return.screenPoint.label"] = "屏幕坐标点",
        ["input.mouseDoubleClick.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["input.mouseDoubleClick.return.windowPoint.label"] = "窗口坐标点",
        ["input.mouseDoubleClick.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["input.mouseDown.window.label"] = "窗口",
        ["input.mouseDown.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseDown.return.screenPoint.label"] = "屏幕坐标点",
        ["input.mouseDown.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["input.mouseDown.return.windowPoint.label"] = "窗口坐标点",
        ["input.mouseDown.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["input.mouseUp.window.label"] = "窗口",
        ["input.mouseUp.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseUp.return.screenPoint.label"] = "屏幕坐标点",
        ["input.mouseUp.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["input.mouseUp.return.windowPoint.label"] = "窗口坐标点",
        ["input.mouseUp.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["input.mouseScroll.window.label"] = "窗口",
        ["input.mouseScroll.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseScroll.return.screenPoint.label"] = "屏幕坐标点",
        ["input.mouseScroll.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["input.mouseScroll.return.windowPoint.label"] = "窗口坐标点",
        ["input.mouseScroll.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["input.mouseDrag.window.label"] = "窗口",
        ["input.mouseDrag.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseDrag.return.screenStartPoint.label"] = "屏幕起点",
        ["input.mouseDrag.return.screenStartPoint.hint"] = "拖拽实际起点的屏幕坐标，basis 为 screen。",
        ["input.mouseDrag.return.screenEndPoint.label"] = "屏幕终点",
        ["input.mouseDrag.return.screenEndPoint.hint"] = "拖拽实际终点的屏幕坐标，basis 为 screen。",
        ["input.mouseDrag.return.windowStartPoint.label"] = "窗口起点",
        ["input.mouseDrag.return.windowStartPoint.hint"] = "拖拽实际起点按目标窗口客户区左上角计算，basis 为 window。",
        ["input.mouseDrag.return.windowEndPoint.label"] = "窗口终点",
        ["input.mouseDrag.return.windowEndPoint.hint"] = "拖拽实际终点按目标窗口客户区左上角计算，basis 为 window。",
        ["vision.captureWindow.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.captureWindow.return.screenPoint.hint"] = "截取窗口矩形的中心，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.captureWindow.return.windowPoint.label"] = "窗口坐标点",
        ["vision.captureWindow.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.capture.window.label"] = "窗口",
        ["vision.capture.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.capture.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.capture.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.capture.return.windowPoint.label"] = "窗口坐标点",
        ["vision.capture.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.findImage.window.label"] = "窗口",
        ["vision.findImage.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.findImage.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.findImage.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.findImage.return.windowPoint.label"] = "窗口坐标点",
        ["vision.findImage.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.waitImage.window.label"] = "窗口",
        ["vision.waitImage.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.waitImage.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.waitImage.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.waitImage.return.windowPoint.label"] = "窗口坐标点",
        ["vision.waitImage.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.clickImage.window.label"] = "窗口",
        ["vision.clickImage.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.clickImage.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.clickImage.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.clickImage.return.windowPoint.label"] = "窗口坐标点",
        ["vision.clickImage.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.getPixel.window.label"] = "窗口",
        ["vision.getPixel.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.getPixel.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.getPixel.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.getPixel.return.windowPoint.label"] = "窗口坐标点",
        ["vision.getPixel.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.waitColor.window.label"] = "窗口",
        ["vision.waitColor.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.waitColor.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.waitColor.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.waitColor.return.windowPoint.label"] = "窗口坐标点",
        ["vision.waitColor.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.findColor.window.label"] = "窗口",
        ["vision.findColor.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.findColor.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.findColor.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.findColor.return.windowPoint.label"] = "窗口坐标点",
        ["vision.findColor.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.waitStable.window.label"] = "窗口",
        ["vision.waitStable.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.waitStable.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.waitStable.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.waitStable.return.windowPoint.label"] = "窗口坐标点",
        ["vision.waitStable.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.findColors.window.label"] = "窗口",
        ["vision.findColors.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.findColors.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.findColors.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.findColors.return.windowPoint.label"] = "窗口坐标点",
        ["vision.findColors.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.detect.window.label"] = "窗口",
        ["vision.detect.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.detect.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.detect.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.detect.return.windowPoint.label"] = "窗口坐标点",
        ["vision.detect.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.waitDetect.window.label"] = "窗口",
        ["vision.waitDetect.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.waitDetect.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.waitDetect.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.waitDetect.return.windowPoint.label"] = "窗口坐标点",
        ["vision.waitDetect.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["vision.clickDetect.window.label"] = "窗口",
        ["vision.clickDetect.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["vision.clickDetect.return.screenPoint.label"] = "屏幕坐标点",
        ["vision.clickDetect.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["vision.clickDetect.return.windowPoint.label"] = "窗口坐标点",
        ["vision.clickDetect.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["ocr.recognize.window.label"] = "窗口",
        ["ocr.recognize.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["ocr.recognize.return.screenPoint.label"] = "屏幕坐标点",
        ["ocr.recognize.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["ocr.recognize.return.windowPoint.label"] = "窗口坐标点",
        ["ocr.recognize.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["ocr.findText.window.label"] = "窗口",
        ["ocr.findText.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["ocr.findText.return.screenPoint.label"] = "屏幕坐标点",
        ["ocr.findText.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["ocr.findText.return.windowPoint.label"] = "窗口坐标点",
        ["ocr.findText.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["ocr.clickText.window.label"] = "窗口",
        ["ocr.clickText.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["ocr.clickText.return.screenPoint.label"] = "屏幕坐标点",
        ["ocr.clickText.return.screenPoint.hint"] = "这一步实际使用的屏幕坐标，x 与 y 是屏幕像素，basis 为 screen。",
        ["ocr.clickText.return.windowPoint.label"] = "窗口坐标点",
        ["ocr.clickText.return.windowPoint.hint"] = "同一点按目标窗口客户区左上角计算，x 与 y 是窗口像素，basis 为 window。",
        ["uia.exists.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.find.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.waitElement.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.click.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.invoke.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.setText.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.read.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.select.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.check.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.expand.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.scrollIntoView.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["uia.readTable.window.hint"] = "获取窗口：先点目标窗口再按 F1；标题、进程名、窗口类和句柄一起记下，运行时按选中的一项重新认窗口。",
        ["input.mouseMove.returns.label"] = "要留下的结果",
        ["input.mouseMove.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["input.mouseMoveRelative.returns.label"] = "要留下的结果",
        ["input.mouseMoveRelative.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["input.mouseClick.returns.label"] = "要留下的结果",
        ["input.mouseClick.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["input.mouseDoubleClick.returns.label"] = "要留下的结果",
        ["input.mouseDoubleClick.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["input.mouseDown.returns.label"] = "要留下的结果",
        ["input.mouseDown.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["input.mouseUp.returns.label"] = "要留下的结果",
        ["input.mouseUp.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["input.mouseScroll.returns.label"] = "要留下的结果",
        ["input.mouseScroll.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["input.mouseDrag.returns.label"] = "要留下的结果",
        ["input.mouseDrag.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["vision.waitColor.returns.label"] = "要留下的结果",
        ["vision.waitColor.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["vision.waitStable.returns.label"] = "要留下的结果",
        ["vision.waitStable.returns.hint"] = "勾上这一步要留下的结果：每一项各自成为一个变量，名字可以逐行修改；不勾就不留下结果。",
        ["file.readText.return.lines.label"] = "行",
        ["file.readText.return.lines.hint"] = "文件按行切开的列表；行数、空行与去空格只作用于它。",
        ["vision.getPixel.return.number.label"] = "颜色数值",
        ["vision.getPixel.return.number.hint"] = "同一颜色的整数写法，蓝色在最高字节；可以和「颜色」一起勾。",
        ["clipboard.readImage.return.width.label"] = "宽度",
        ["clipboard.readImage.return.width.hint"] = "图片宽度（像素）；没有图片时为空。",
        ["clipboard.readImage.return.height.label"] = "高度",
        ["clipboard.readImage.return.height.hint"] = "图片高度（像素）；没有图片时为空。",
        ["file.copy.returns.label"] = "要留下的结果",
        ["file.copy.returns.hint"] = ReturnsHintText,
        ["file.copy.return.path.label"] = "落在哪里",
        ["file.copy.return.path.hint"] = "这一步结束后文件实际所在的位置。",
        ["file.move.returns.label"] = "要留下的结果",
        ["file.move.returns.hint"] = ReturnsHintText,
        ["file.move.return.path.label"] = "落在哪里",
        ["file.move.return.path.hint"] = "这一步结束后文件实际所在的位置。",
        ["vision.capture.return.path.label"] = "存到的文件",
        ["vision.capture.return.path.hint"] = "图片保存到的文件；「存到文件」留空时为空。",
        ["vision.captureWindow.return.path.label"] = "存到的文件",
        ["vision.captureWindow.return.path.hint"] = "图片保存到的文件；「存到文件」留空时为空。",
        ["window.waitFor.return.window.label"] = "窗口",
        ["window.waitFor.return.window.hint"] = "等到的窗口，字段与 window.info 相同，可直接交给下一步的窗口字段。",
        ["system.ime.return.layouts.label"] = "已安装的布局",
        ["system.ime.return.layouts.hint"] = "「列出已安装的布局」时的布局名，一项一条；读取或切换时为空。",

        ["vision.findImage.recognitionMode.label"] = "识别方式",
        ["vision.findImage.recognitionMode.hint"] = "选择只查找一次，还是等待出现。",
        ["vision.findImage.recognitionMode.option.once"] = "只查找一次",
        ["vision.findImage.recognitionMode.option.wait"] = "等待出现",
        ["vision.findImage.waitTimeoutMs.label"] = "等待超时",
        ["vision.findImage.waitTimeoutMs.hint"] = "等待出现时最多等待多久，默认 30000 毫秒。",
        ["vision.findImage.waitIntervalMs.label"] = "等待间隔",
        ["vision.findImage.waitIntervalMs.hint"] = "等待期间两次检查之间的间隔，默认 500 毫秒。",
        ["vision.findImage.followUp.label"] = "附加动作",
        ["vision.findImage.followUp.hint"] = "命中后要做的动作：无、移动、单击、双击、拖拽或滚动。",
        ["vision.findImage.followUp.option.none"] = "无",
        ["vision.findImage.followUp.option.move"] = "移动鼠标",
        ["vision.findImage.followUp.option.click"] = "单击",
        ["vision.findImage.followUp.option.doubleClick"] = "双击",
        ["vision.findImage.followUp.option.drag"] = "拖拽",
        ["vision.findImage.followUp.option.scroll"] = "滚动",
        ["vision.findImage.targetPosition.label"] = "目标位置",
        ["vision.findImage.targetPosition.hint"] = "命中框内从哪里算起，默认中心；再叠加偏移。",
        ["vision.findImage.targetPosition.option.center"] = "中心",
        ["vision.findImage.targetPosition.option.topLeft"] = "左上",
        ["vision.findImage.targetPosition.option.topRight"] = "右上",
        ["vision.findImage.targetPosition.option.bottomLeft"] = "左下",
        ["vision.findImage.targetPosition.option.bottomRight"] = "右下",
        ["vision.findImage.offsetX.label"] = "偏移 X",
        ["vision.findImage.offsetX.hint"] = "在目标位置基础上向右移动的像素，默认 0。",
        ["vision.findImage.offsetY.label"] = "偏移 Y",
        ["vision.findImage.offsetY.hint"] = "在目标位置基础上向下移动的像素，默认 0。",
        ["vision.findImage.moveDurationMs.label"] = "移动时长",
        ["vision.findImage.moveDurationMs.hint"] = "移动到目标位置所用的时间，默认 250 毫秒。",
        ["vision.findImage.mouseButton.label"] = "鼠标按键",
        ["vision.findImage.mouseButton.hint"] = "单击或双击使用的按键，默认左键。",
        ["vision.findImage.mouseButton.option.left"] = "左键",
        ["vision.findImage.mouseButton.option.right"] = "右键",
        ["vision.findImage.mouseButton.option.middle"] = "中键",
        ["vision.findImage.mouseButton.option.back"] = "后退键",
        ["vision.findImage.mouseButton.option.forward"] = "前进键",
        ["vision.findImage.variance.label"] = "随机偏移",
        ["vision.findImage.variance.hint"] = "在目标点附近随机移动的像素，默认 0。",
        ["vision.findImage.confirmMs.label"] = "确认等待",
        ["vision.findImage.confirmMs.hint"] = "命中后等待多久再确认目标仍在，默认 0 毫秒。",
        ["vision.findImage.dragEndOffsetX.label"] = "拖拽终点偏移 X",
        ["vision.findImage.dragEndOffsetX.hint"] = "拖拽终点相对于起点的横向偏移，默认 0。",
        ["vision.findImage.dragEndOffsetY.label"] = "拖拽终点偏移 Y",
        ["vision.findImage.dragEndOffsetY.hint"] = "拖拽终点相对于起点的纵向偏移，默认 0。",
        ["vision.findImage.dragDurationMs.label"] = "拖拽时长",
        ["vision.findImage.dragDurationMs.hint"] = "从起点拖到终点所用的时间，默认 300 毫秒。",
        ["vision.findImage.scrollDirection.label"] = "滚动方向",
        ["vision.findImage.scrollDirection.hint"] = "滚轮滚动的方向，默认向下。",
        ["vision.findImage.scrollDirection.option.up"] = "向上",
        ["vision.findImage.scrollDirection.option.down"] = "向下",
        ["vision.findImage.scrollDirection.option.left"] = "向左",
        ["vision.findImage.scrollDirection.option.right"] = "向右",
        ["vision.findImage.scrollAmount.label"] = "滚动量",
        ["vision.findImage.scrollAmount.hint"] = "滚轮滚动的格数，默认 3。",
        ["ocr.findText.recognitionMode.label"] = "识别方式",
        ["ocr.findText.recognitionMode.hint"] = "选择只查找一次，还是等待出现。",
        ["ocr.findText.recognitionMode.option.once"] = "只查找一次",
        ["ocr.findText.recognitionMode.option.wait"] = "等待出现",
        ["ocr.findText.waitTimeoutMs.label"] = "等待超时",
        ["ocr.findText.waitTimeoutMs.hint"] = "等待出现时最多等待多久，默认 30000 毫秒。",
        ["ocr.findText.waitIntervalMs.label"] = "等待间隔",
        ["ocr.findText.waitIntervalMs.hint"] = "等待期间两次检查之间的间隔，默认 500 毫秒。",
        ["ocr.findText.followUp.label"] = "附加动作",
        ["ocr.findText.followUp.hint"] = "命中后要做的动作：无、移动、单击、双击、拖拽或滚动。",
        ["ocr.findText.followUp.option.none"] = "无",
        ["ocr.findText.followUp.option.move"] = "移动鼠标",
        ["ocr.findText.followUp.option.click"] = "单击",
        ["ocr.findText.followUp.option.doubleClick"] = "双击",
        ["ocr.findText.followUp.option.drag"] = "拖拽",
        ["ocr.findText.followUp.option.scroll"] = "滚动",
        ["ocr.findText.targetPosition.label"] = "目标位置",
        ["ocr.findText.targetPosition.hint"] = "命中框内从哪里算起，默认中心；再叠加偏移。",
        ["ocr.findText.targetPosition.option.center"] = "中心",
        ["ocr.findText.targetPosition.option.topLeft"] = "左上",
        ["ocr.findText.targetPosition.option.topRight"] = "右上",
        ["ocr.findText.targetPosition.option.bottomLeft"] = "左下",
        ["ocr.findText.targetPosition.option.bottomRight"] = "右下",
        ["ocr.findText.offsetX.label"] = "偏移 X",
        ["ocr.findText.offsetX.hint"] = "在目标位置基础上向右移动的像素，默认 0。",
        ["ocr.findText.offsetY.label"] = "偏移 Y",
        ["ocr.findText.offsetY.hint"] = "在目标位置基础上向下移动的像素，默认 0。",
        ["ocr.findText.moveDurationMs.label"] = "移动时长",
        ["ocr.findText.moveDurationMs.hint"] = "移动到目标位置所用的时间，默认 250 毫秒。",
        ["ocr.findText.mouseButton.label"] = "鼠标按键",
        ["ocr.findText.mouseButton.hint"] = "单击或双击使用的按键，默认左键。",
        ["ocr.findText.mouseButton.option.left"] = "左键",
        ["ocr.findText.mouseButton.option.right"] = "右键",
        ["ocr.findText.mouseButton.option.middle"] = "中键",
        ["ocr.findText.mouseButton.option.back"] = "后退键",
        ["ocr.findText.mouseButton.option.forward"] = "前进键",
        ["ocr.findText.variance.label"] = "随机偏移",
        ["ocr.findText.variance.hint"] = "在目标点附近随机移动的像素，默认 0。",
        ["ocr.findText.confirmMs.label"] = "确认等待",
        ["ocr.findText.confirmMs.hint"] = "命中后等待多久再确认目标仍在，默认 0 毫秒。",
        ["ocr.findText.dragEndOffsetX.label"] = "拖拽终点偏移 X",
        ["ocr.findText.dragEndOffsetX.hint"] = "拖拽终点相对于起点的横向偏移，默认 0。",
        ["ocr.findText.dragEndOffsetY.label"] = "拖拽终点偏移 Y",
        ["ocr.findText.dragEndOffsetY.hint"] = "拖拽终点相对于起点的纵向偏移，默认 0。",
        ["ocr.findText.dragDurationMs.label"] = "拖拽时长",
        ["ocr.findText.dragDurationMs.hint"] = "从起点拖到终点所用的时间，默认 300 毫秒。",
        ["ocr.findText.scrollDirection.label"] = "滚动方向",
        ["ocr.findText.scrollDirection.hint"] = "滚轮滚动的方向，默认向下。",
        ["ocr.findText.scrollDirection.option.up"] = "向上",
        ["ocr.findText.scrollDirection.option.down"] = "向下",
        ["ocr.findText.scrollDirection.option.left"] = "向左",
        ["ocr.findText.scrollDirection.option.right"] = "向右",
        ["ocr.findText.scrollAmount.label"] = "滚动量",
        ["ocr.findText.scrollAmount.hint"] = "滚轮滚动的格数，默认 3。",
        ["vision.findColor.recognitionMode.label"] = "识别方式",
        ["vision.findColor.recognitionMode.hint"] = "选择只查找一次，还是等待出现。",
        ["vision.findColor.recognitionMode.option.once"] = "只查找一次",
        ["vision.findColor.recognitionMode.option.wait"] = "等待出现",
        ["vision.findColor.waitTimeoutMs.label"] = "等待超时",
        ["vision.findColor.waitTimeoutMs.hint"] = "等待出现时最多等待多久，默认 30000 毫秒。",
        ["vision.findColor.waitIntervalMs.label"] = "等待间隔",
        ["vision.findColor.waitIntervalMs.hint"] = "等待期间两次检查之间的间隔，默认 500 毫秒。",
        ["vision.findColor.followUp.label"] = "附加动作",
        ["vision.findColor.followUp.hint"] = "命中后要做的动作：无、移动、单击、双击、拖拽或滚动。",
        ["vision.findColor.followUp.option.none"] = "无",
        ["vision.findColor.followUp.option.move"] = "移动鼠标",
        ["vision.findColor.followUp.option.click"] = "单击",
        ["vision.findColor.followUp.option.doubleClick"] = "双击",
        ["vision.findColor.followUp.option.drag"] = "拖拽",
        ["vision.findColor.followUp.option.scroll"] = "滚动",
        ["vision.findColor.targetPosition.label"] = "目标位置",
        ["vision.findColor.targetPosition.hint"] = "命中框内从哪里算起，默认中心；再叠加偏移。",
        ["vision.findColor.targetPosition.option.center"] = "中心",
        ["vision.findColor.targetPosition.option.topLeft"] = "左上",
        ["vision.findColor.targetPosition.option.topRight"] = "右上",
        ["vision.findColor.targetPosition.option.bottomLeft"] = "左下",
        ["vision.findColor.targetPosition.option.bottomRight"] = "右下",
        ["vision.findColor.offsetX.label"] = "偏移 X",
        ["vision.findColor.offsetX.hint"] = "在目标位置基础上向右移动的像素，默认 0。",
        ["vision.findColor.offsetY.label"] = "偏移 Y",
        ["vision.findColor.offsetY.hint"] = "在目标位置基础上向下移动的像素，默认 0。",
        ["vision.findColor.moveDurationMs.label"] = "移动时长",
        ["vision.findColor.moveDurationMs.hint"] = "移动到目标位置所用的时间，默认 250 毫秒。",
        ["vision.findColor.mouseButton.label"] = "鼠标按键",
        ["vision.findColor.mouseButton.hint"] = "单击或双击使用的按键，默认左键。",
        ["vision.findColor.mouseButton.option.left"] = "左键",
        ["vision.findColor.mouseButton.option.right"] = "右键",
        ["vision.findColor.mouseButton.option.middle"] = "中键",
        ["vision.findColor.mouseButton.option.back"] = "后退键",
        ["vision.findColor.mouseButton.option.forward"] = "前进键",
        ["vision.findColor.variance.label"] = "随机偏移",
        ["vision.findColor.variance.hint"] = "在目标点附近随机移动的像素，默认 0。",
        ["vision.findColor.confirmMs.label"] = "确认等待",
        ["vision.findColor.confirmMs.hint"] = "命中后等待多久再确认目标仍在，默认 0 毫秒。",
        ["vision.findColor.dragEndOffsetX.label"] = "拖拽终点偏移 X",
        ["vision.findColor.dragEndOffsetX.hint"] = "拖拽终点相对于起点的横向偏移，默认 0。",
        ["vision.findColor.dragEndOffsetY.label"] = "拖拽终点偏移 Y",
        ["vision.findColor.dragEndOffsetY.hint"] = "拖拽终点相对于起点的纵向偏移，默认 0。",
        ["vision.findColor.dragDurationMs.label"] = "拖拽时长",
        ["vision.findColor.dragDurationMs.hint"] = "从起点拖到终点所用的时间，默认 300 毫秒。",
        ["vision.findColor.scrollDirection.label"] = "滚动方向",
        ["vision.findColor.scrollDirection.hint"] = "滚轮滚动的方向，默认向下。",
        ["vision.findColor.scrollDirection.option.up"] = "向上",
        ["vision.findColor.scrollDirection.option.down"] = "向下",
        ["vision.findColor.scrollDirection.option.left"] = "向左",
        ["vision.findColor.scrollDirection.option.right"] = "向右",
        ["vision.findColor.scrollAmount.label"] = "滚动量",
        ["vision.findColor.scrollAmount.hint"] = "滚轮滚动的格数，默认 3。",
        ["vision.detect.recognitionMode.label"] = "识别方式",
        ["vision.detect.recognitionMode.hint"] = "选择只查找一次，还是等待出现。",
        ["vision.detect.recognitionMode.option.once"] = "只查找一次",
        ["vision.detect.recognitionMode.option.wait"] = "等待出现",
        ["vision.detect.waitTimeoutMs.label"] = "等待超时",
        ["vision.detect.waitTimeoutMs.hint"] = "等待出现时最多等待多久，默认 30000 毫秒。",
        ["vision.detect.waitIntervalMs.label"] = "等待间隔",
        ["vision.detect.waitIntervalMs.hint"] = "等待期间两次检查之间的间隔，默认 500 毫秒。",
        ["vision.detect.followUp.label"] = "附加动作",
        ["vision.detect.followUp.hint"] = "命中后要做的动作：无、移动、单击、双击、拖拽或滚动。",
        ["vision.detect.followUp.option.none"] = "无",
        ["vision.detect.followUp.option.move"] = "移动鼠标",
        ["vision.detect.followUp.option.click"] = "单击",
        ["vision.detect.followUp.option.doubleClick"] = "双击",
        ["vision.detect.followUp.option.drag"] = "拖拽",
        ["vision.detect.followUp.option.scroll"] = "滚动",
        ["vision.detect.targetPosition.label"] = "目标位置",
        ["vision.detect.targetPosition.hint"] = "命中框内从哪里算起，默认中心；再叠加偏移。",
        ["vision.detect.targetPosition.option.center"] = "中心",
        ["vision.detect.targetPosition.option.topLeft"] = "左上",
        ["vision.detect.targetPosition.option.topRight"] = "右上",
        ["vision.detect.targetPosition.option.bottomLeft"] = "左下",
        ["vision.detect.targetPosition.option.bottomRight"] = "右下",
        ["vision.detect.offsetX.label"] = "偏移 X",
        ["vision.detect.offsetX.hint"] = "在目标位置基础上向右移动的像素，默认 0。",
        ["vision.detect.offsetY.label"] = "偏移 Y",
        ["vision.detect.offsetY.hint"] = "在目标位置基础上向下移动的像素，默认 0。",
        ["vision.detect.moveDurationMs.label"] = "移动时长",
        ["vision.detect.moveDurationMs.hint"] = "移动到目标位置所用的时间，默认 250 毫秒。",
        ["vision.detect.mouseButton.label"] = "鼠标按键",
        ["vision.detect.mouseButton.hint"] = "单击或双击使用的按键，默认左键。",
        ["vision.detect.mouseButton.option.left"] = "左键",
        ["vision.detect.mouseButton.option.right"] = "右键",
        ["vision.detect.mouseButton.option.middle"] = "中键",
        ["vision.detect.mouseButton.option.back"] = "后退键",
        ["vision.detect.mouseButton.option.forward"] = "前进键",
        ["vision.detect.variance.label"] = "随机偏移",
        ["vision.detect.variance.hint"] = "在目标点附近随机移动的像素，默认 0。",
        ["vision.detect.confirmMs.label"] = "确认等待",
        ["vision.detect.confirmMs.hint"] = "命中后等待多久再确认目标仍在，默认 0 毫秒。",
        ["vision.detect.dragEndOffsetX.label"] = "拖拽终点偏移 X",
        ["vision.detect.dragEndOffsetX.hint"] = "拖拽终点相对于起点的横向偏移，默认 0。",
        ["vision.detect.dragEndOffsetY.label"] = "拖拽终点偏移 Y",
        ["vision.detect.dragEndOffsetY.hint"] = "拖拽终点相对于起点的纵向偏移，默认 0。",
        ["vision.detect.dragDurationMs.label"] = "拖拽时长",
        ["vision.detect.dragDurationMs.hint"] = "从起点拖到终点所用的时间，默认 300 毫秒。",
        ["vision.detect.scrollDirection.label"] = "滚动方向",
        ["vision.detect.scrollDirection.hint"] = "滚轮滚动的方向，默认向下。",
        ["vision.detect.scrollDirection.option.up"] = "向上",
        ["vision.detect.scrollDirection.option.down"] = "向下",
        ["vision.detect.scrollDirection.option.left"] = "向左",
        ["vision.detect.scrollDirection.option.right"] = "向右",
        ["vision.detect.scrollAmount.label"] = "滚动量",
        ["vision.detect.scrollAmount.hint"] = "滚轮滚动的格数，默认 3。",
        ["uia.find.recognitionMode.label"] = "识别方式",
        ["uia.find.recognitionMode.hint"] = "选择只查找一次，还是等待出现。",
        ["uia.find.recognitionMode.option.once"] = "只查找一次",
        ["uia.find.recognitionMode.option.wait"] = "等待出现",
        ["uia.find.waitTimeoutMs.label"] = "等待超时",
        ["uia.find.waitTimeoutMs.hint"] = "等待出现时最多等待多久，默认 30000 毫秒。",
        ["uia.find.waitIntervalMs.label"] = "等待间隔",
        ["uia.find.waitIntervalMs.hint"] = "等待期间两次检查之间的间隔，默认 500 毫秒。",
        ["uia.find.followUp.label"] = "附加动作",
        ["uia.find.followUp.hint"] = "命中后要做的动作：无、移动、单击、双击、拖拽或滚动。",
        ["uia.find.followUp.option.none"] = "无",
        ["uia.find.followUp.option.move"] = "移动鼠标",
        ["uia.find.followUp.option.click"] = "单击",
        ["uia.find.followUp.option.doubleClick"] = "双击",
        ["uia.find.followUp.option.drag"] = "拖拽",
        ["uia.find.followUp.option.scroll"] = "滚动",
        ["uia.find.targetPosition.label"] = "目标位置",
        ["uia.find.targetPosition.hint"] = "命中框内从哪里算起，默认中心；再叠加偏移。",
        ["uia.find.targetPosition.option.center"] = "中心",
        ["uia.find.targetPosition.option.topLeft"] = "左上",
        ["uia.find.targetPosition.option.topRight"] = "右上",
        ["uia.find.targetPosition.option.bottomLeft"] = "左下",
        ["uia.find.targetPosition.option.bottomRight"] = "右下",
        ["uia.find.offsetX.label"] = "偏移 X",
        ["uia.find.offsetX.hint"] = "在目标位置基础上向右移动的像素，默认 0。",
        ["uia.find.offsetY.label"] = "偏移 Y",
        ["uia.find.offsetY.hint"] = "在目标位置基础上向下移动的像素，默认 0。",
        ["uia.find.moveDurationMs.label"] = "移动时长",
        ["uia.find.moveDurationMs.hint"] = "移动到目标位置所用的时间，默认 250 毫秒。",
        ["uia.find.mouseButton.label"] = "鼠标按键",
        ["uia.find.mouseButton.hint"] = "单击或双击使用的按键，默认左键。",
        ["uia.find.mouseButton.option.left"] = "左键",
        ["uia.find.mouseButton.option.right"] = "右键",
        ["uia.find.mouseButton.option.middle"] = "中键",
        ["uia.find.mouseButton.option.back"] = "后退键",
        ["uia.find.mouseButton.option.forward"] = "前进键",
        ["uia.find.variance.label"] = "随机偏移",
        ["uia.find.variance.hint"] = "在目标点附近随机移动的像素，默认 0。",
        ["uia.find.confirmMs.label"] = "确认等待",
        ["uia.find.confirmMs.hint"] = "命中后等待多久再确认目标仍在，默认 0 毫秒。",
        ["uia.find.dragEndOffsetX.label"] = "拖拽终点偏移 X",
        ["uia.find.dragEndOffsetX.hint"] = "拖拽终点相对于起点的横向偏移，默认 0。",
        ["uia.find.dragEndOffsetY.label"] = "拖拽终点偏移 Y",
        ["uia.find.dragEndOffsetY.hint"] = "拖拽终点相对于起点的纵向偏移，默认 0。",
        ["uia.find.dragDurationMs.label"] = "拖拽时长",
        ["uia.find.dragDurationMs.hint"] = "从起点拖到终点所用的时间，默认 300 毫秒。",
        ["uia.find.scrollDirection.label"] = "滚动方向",
        ["uia.find.scrollDirection.hint"] = "滚轮滚动的方向，默认向下。",
        ["uia.find.scrollDirection.option.up"] = "向上",
        ["uia.find.scrollDirection.option.down"] = "向下",
        ["uia.find.scrollDirection.option.left"] = "向左",
        ["uia.find.scrollDirection.option.right"] = "向右",
        ["uia.find.scrollAmount.label"] = "滚动量",
        ["uia.find.scrollAmount.hint"] = "滚轮滚动的格数，默认 3。",
    };

    /// <summary>
    /// The one choice every window rule asks is the same five ways wherever a window is recognised,
    /// so it is worded once and written into the table for each action that asks it — sixty fields
    /// with the same five lines written out is sixty chances for the wording to drift apart. What
    /// the settings beside the field do differs from one family to the next, which is the sentence
    /// each of them adds.
    /// </summary>
    static ActionStrings()
    {
        // The three text-comparison switches mean the same thing wherever they appear. Their
        // labels are filled in from the catalogue so a new action that compares text cannot ship
        // with an English-only pair of switches.
        foreach (var action in ActionSemanticsCatalog.All)
        {
            foreach (var parameter in action.Parameters.Where(parameter =>
                         parameter.Name is "caseSensitive" or "trim" or "multiline"))
            {
                var (label, hint) = parameter.Name switch
                {
                    "caseSensitive" => ("区分大小写", "默认关；打开后按原样比较字母大小写。"),
                    "trim" => ("去掉两端空格", "只在「等于」这一档生效；默认开。"),
                    _ => ("正则按行", "只在「正则」这一档生效；默认关，打开后 ^ 和 $ 按每一行算。"),
                };
                Chinese.TryAdd($"{action.Key}.{parameter.Name}.label", label);
                Chinese.TryAdd($"{action.Key}.{parameter.Name}.hint", hint);
            }
        }


        // The element actions recognise the window they look in with the same two fields the window
        // actions use, and they all say the same thing about an empty one. Bringing a window to the
        // front is the one of them with nothing to do without a match text, so its own line says so.
        foreach (var action in ElementActions)
        {
            Chinese[$"{action}.window.label"] = WindowMatchTextLabel;
            Chinese[$"{action}.window.hint"] = ElementWindowHint;
        }

    }

    /// <summary>The actions that name the one window they act on.</summary>
    private static readonly string[] WindowActions =
    [
        "window.exists", "window.waitFor", "window.activate", "window.minimize", "window.maximize",
        "window.restore", "window.move", "window.close", "window.list", "window.info",
        "vision.captureWindow",
    ];

    /// <summary>
    /// The steps that name the window their coordinates are counted from, which is also the window
    /// their pixels come out of.
    /// </summary>
    private static readonly string[] AnchorActions =
    [
        "vision.capture", "vision.findImage", "vision.waitImage", "vision.clickImage",
        "vision.getPixel", "vision.waitColor", "vision.findColor", "vision.findColors",
        "vision.detect", "vision.waitDetect", "vision.clickDetect",
        "vision.waitStable", "ocr.recognize", "ocr.findText", "ocr.clickText",
        "input.mouseMove", "input.mouseClick", "input.mouseDoubleClick", "input.mouseDown",
        "input.mouseUp", "input.mouseScroll", "input.mouseDrag",
    ];

    /// <summary>
    /// The element actions look inside a window of their own, named with the same two fields the
    /// window actions use. Bringing a window to the front asks the same choice but cannot be left
    /// without a match text, so it is worded apart from these.
    /// </summary>
    private static readonly string[] ElementActions =
    [
        "uia.exists", "uia.find", "uia.waitElement", "uia.click", "uia.invoke", "uia.setText",
        "uia.read", "uia.select", "uia.check", "uia.expand", "uia.scrollIntoView",
        "uia.readTable",
    ];

    /// <summary>The actions that post their input at a window of their own.</summary>
    private static readonly string[] TargetActions =
    [
        "input.keyPress", "input.keyDown", "input.keyUp", "input.keySequence", "input.hotkey",
        "input.typeText", "input.mouseMove", "input.mouseMoveRelative", "input.mouseClick",
        "input.mouseDoubleClick", "input.mouseDown", "input.mouseUp", "input.mouseScroll",
        "input.mouseDrag",
    ];
}
