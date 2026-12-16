# C++ 面试知识库：专题、示例与问答

> 来源：CPP-Quant-Offer，Copyright (c) 2026 XiaoXKKK and CPP-Quant-Offer contributors，MIT 许可证。
> 完整许可文本保存在资料包 original/CPP-Quant-Offer/LICENSE；本文件整理了原专题、示例和问答。

## ABI 与 name mangling：从符号到二进制接口

### 专题说明

#### 30 秒面试回答

ABI 约定已经编译的组件如何协作，包括符号名称、参数与返回值传递、对象布局和运行时协议。name mangling 是其中用于编码 C++ 实体名称的一部分。`extern "C"` 指定 C 语言链接，但不会统一所有平台的布局、标准库或分配器。判断能否直接换库，要同时核对目标 ABI、公开类型、所有权与失败语义；链接成功只证明部分符号引用得到了解析。

#### 核心概念

本文语言规则以 C++20 为准。可执行与符号实验限定 Linux x86-64、GCC 13.3、ELF，使用 Itanium C++ ABI 相关约定及 System V AMD64 psABI；不推广到 Windows/MSVC。调用序列的引用固定为公开 AMD64 ABI Draft 0.99.6 的第 3.2 节，不将旧草案中其他硬件范围描述作为当前平台事实。

| 层次             | 需要双方一致的内容                   | 能看到的证据                   |
| ---------------- | ------------------------------------ | ------------------------------ |
| 源码 API         | 声明、参数含义、错误处理             | 头文件和调用代码               |
| 语言链接         | C 或 C++ 语言链接等规则              | `extern "C"` 声明与定义        |
| 符号编码与绑定   | 哪个名字对应哪个实体、如何解析引用   | `nm` 与 `readelf` 符号表       |
| 调用约定         | 参数和结果放在哪里、寄存器与栈规则   | 目标 psABI 与生成代码          |
| 对象及运行时 ABI | 类型布局、异常机制、库对象和释放方式 | ABI 文档、构建配置与二进制测试 |

C++ 标准规定语言链接的语义，也明确名称表示和调用约定中的一些属性由实现决定。它不要求所有编译器采用相同的名称编码或寄存器分配方案。C++20 语言链接

Itanium C++ ABI 描述 C++ 数据布局、名字编码以及相应运行时接口，并建立在平台基础 C ABI 之上。它的名字不表示本文程序运行在 Itanium 处理器上，也不能代替目标平台最终的 ABI 规定。Itanium C++ ABI 范围

#### 原理深入

##### 重载从源码走到符号表

编译器先按 C++ 规则确定调用的具体函数，再生成对相应符号的定义或引用。在本文工具链中，`abi_demo::scale(unsigned)` 和 `abi_demo::scale(double)` 分别产生：

```text
_ZN8abi_demo5scaleEj
_ZN8abi_demo5scaleEd
```

这里的 `_Z`、名字长度、嵌套作用域和类型编码来自所采用的 ABI。`j` 与 `d` 在这两个符号中区分 `unsigned int` 和 `double`。读符号时用工具解码即可，不必靠背诵完整语法排障。Itanium 外部名称编码

普通非模板函数的名称编码不包含返回类型，模板函数等上下文另有规则。因此，把声明的返回类型改了，旧调用方仍可能找到同名定义，却按错误方式取得返回值。同名用户类的完整字段布局也不编码进每个函数符号，单看名称相同无法证明二进制兼容。

##### C 链接与调用约定分别核对

demo 的 `abi_sum_v1` 使用 `extern "C"`，在本机目标文件中名称就是 `abi_sum_v1`。这个声明不会把函数体改成 C，也不会把 C++ 参数类型转换成其他语言可识别的类型。若参数仍是 `std::string`，接收方仍需满足它的构造、布局和运行时要求。

System V AMD64 psABI 先按类型分类参数。INTEGER 类依次使用适用的 `%rdi`、`%rsi`、`%rdx`、`%rcx`、`%r8`、`%r9`；浮点类使用相应向量寄存器，部分对象走内存。返回类型为 MEMORY 类时，调用方还会传入结果存储地址。不能不看签名就把“前六个参数”全部按整数处理。AMD64 调用序列，第 3.2 节

本文不通过不匹配的函数指针或错误声明执行调用。这样的运行既不能验证兼容性，也可能破坏参数或返回值解释。

##### 标准库也是兼容边界的一部分

libstdc++ 的 dual ABI 通过不同声明支持新旧 `std::string`、`std::list` 等实现。`_GLIBCXX_USE_CXX11_ABI` 的选择与 `-std` 语言模式独立；只把所有文件都设成 `-std=c++20`，并不自动使它们使用同一 ABI。libstdc++ dual ABI

`std::__cxx11` 或 `[abi:cxx11]` 是排查线索，但不是唯一失败方式。一个包含 `std::string` 成员的用户类，在不同库 ABI 下可能仍有相同的用户类型名称。若接口暴露这个类，就要检查布局与构建配置，而不仅是找一个相似的导出符号。

#### 数据结构/系统内部实现

##### ELF 符号表中的几个独立字段

`readelf --symbols` 可显示符号的名称、类型、绑定、可见性及所在节。`FUNC` 表示函数类符号；`GLOBAL`、`LOCAL` 属于绑定；`DEFAULT`、`HIDDEN` 属于可见性。尚未定义的符号常见 `UND`，等待其他输入或相应链接阶段提供定义。ELF 符号表

demo 用 GCC `visibility` 属性把两个 C 链接函数分别标成 default 和 hidden。hidden 符号仍可出现在可重定位目标文件的符号表中，并参与同一最终组件内部的解析；它的名字不向其他组件公开。若组件主动把函数指针传出去，其他组件仍可能间接调用它，因此 hidden 也不是访问控制边界。GCC 13.3 visibility

匿名命名空间中的 `local_adjust` 具有内部链接，本次目标文件中为 `LOCAL DEFAULT`。它与 `GLOBAL HIDDEN` 的 `abi_hidden_probe` 不同。`nm` 都能列出这些代码符号，不能把“看到一个大写 T”解释为“动态库已公开这个接口”。检查共享库公开接口时，还应查看最终产物的动态符号表；本文只对 `.o` 做符号实验，没有创建或装载共享库。

##### 一个版本明确的窄入口

`AbiRequestV1` 使用固定宽度整数字段，入口返回 `int` 状态码，由调用方提供结果对象。接口不转移所有权，不让分配器或 C++ 容器穿过边界；失败时保持输出不变。

本例要求非空参数指向真实存在且可访问的完整 V1 对象。版本与 `struct_size` 是接口协商条件，不能验证任意地址是否有效。它只接受 V1 和精确大小，不宣称添加字段后能自动兼容旧调用方。需要扩展时可保留 V1 并新增 V2 入口，或者另行设计具有最小头部与长度约定的前缀协议。

这里的版本号属于应用接口协议，不是 ELF symbol versioning。固定宽度、标准布局与静态断言减少了部分歧义，但没有消除目标 ABI 条件。完整示例是 C++ 文件，没有提供供 C 编译器使用的公共头文件，也没有验证其他语言的 FFI 调用。

#### C++ runnable demo

运行部分检查两个重载、hidden 函数的同组件调用、正常结果、空参数、版本与大小拒绝，以及有符号结果越界。求和先提升到 64 位再检查范围，错误路径保留原输出。符号实验使用同一源码，不需要辅助翻译单元。

```cpp include=examples/abi-name-mangling.cpp

```

Linux x86-64 环境中编译运行：

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/abi-name-mangling.cpp -o /tmp/abi-demo
/tmp/abi-demo
```

成功输出的最后一行是 `overloads, linkage and versioned boundary checks passed`。前一行的结构体大小、对齐和偏移是当前实现的观察值，不作跨平台断言。

为便于观察独立函数，在不启用 LTO 的情况下编译目标文件并检查符号：

```bash
g++ -std=c++20 -O0 -fno-inline -Wall -Wextra -Wpedantic -Werror -c examples/abi-name-mangling.cpp -o /tmp/abi-demo.o
nm --defined-only /tmp/abi-demo.o
nm --defined-only /tmp/abi-demo.o | c++filt
readelf --file-header /tmp/abi-demo.o
readelf --wide --symbols /tmp/abi-demo.o
```

在 GCC 13.3、GNU Binutils 2.42 上观察到的相关项目如下。省略地址和节编号，避免把链接布局当固定输出：

| 原始符号                            | c++filt 显示                                        | 目标文件绑定与可见性 |
| ----------------------------------- | --------------------------------------------------- | -------------------- |
| `_ZN8abi_demo5scaleEj`              | `abi_demo::scale(unsigned int)`                     | `GLOBAL DEFAULT`     |
| `_ZN8abi_demo5scaleEd`              | `abi_demo::scale(double)`                           | `GLOBAL DEFAULT`     |
| `abi_sum_v1`                        | `abi_sum_v1`                                        | `GLOBAL DEFAULT`     |
| `abi_hidden_probe`                  | `abi_hidden_probe`                                  | `GLOBAL HIDDEN`      |
| `_ZN12_GLOBAL__N_112local_adjustEj` | `(anonymous namespace)::local_adjust(unsigned int)` | `LOCAL DEFAULT`      |

这些符号名属于此目标和配置的可复核结果，不是 C++20 要求所有编译器生成的拼写。`c++filt` 只转换显示文本；`readelf --file-header` 用于确认 ELF 类型和目标架构。优化、内联、LTO 或后续剥离符号可能改变能看到的条目。nm、c++filt、readelf

示例以 GCC 属性演示 ELF 可见性，不能把这些属性写法直接作为 MSVC 导出方案。它没有执行跨语言、跨版本库替换或动态卸载测试。

#### 高频追问

##### 链接成功为何仍会读到错误数据？

链接器主要按目标文件中的符号与重定位信息工作，不会完整比对双方头文件。两个组件对同名类的成员偏移理解不一致，或对返回值方式理解不同，都可能在名称匹配后出错。应把公开类型布局和调用签名列入兼容检查；调试信息中的类型描述不能自动变成链接器的通用验证协议。

##### 跨动态库释放对象是否一律错误？

匹配的分配器、运行时和对象契约可以支持跨组件操作，不能一律判错。对独立交付的库，更易审查的接口是库提供配对的 `create/destroy`、`allocate/release`，或让调用方提供缓冲区。还要规定句柄是否可并发使用，以及最后一次清理前提供该操作的库是否仍可用。

##### extern C 函数会自动阻止异常逃出吗？

不会，语言链接没有替函数体添加异常转换。若边界面向 C 或其他语言，通常应在 C++ 一侧捕获并转为约定状态，同时保持输出和资源清理契约。仅添加 `noexcept` 后让异常逃出，会触发 `std::terminate`。异常说明

兼容工具链的 C++ 组件可以依赖匹配的异常处理 ABI 跨库传播异常；这需要运行时、类型信息及相应配置共同支持。不能由“某两个 C++ 库能抛接异常”推导所有 FFI 组合都安全。Itanium 异常处理接口

#### 容易答错的点

| 判断                                   | 修正                                                     |
| -------------------------------------- | -------------------------------------------------------- |
| ABI 就是名字改编规则                   | 还包括调用约定、布局和运行时接口                         |
| C++ 标准规定 _Z 开头的符号             | 这是本文工具链使用的 ABI 编码约定                        |
| extern C 会让任何函数都能被 C 直接调用 | 参数表示、生命周期、调用约定和错误处理仍要匹配           |
| nm 显示 T 就代表符号被动态导出         | 还要核对可见性和最终产物的动态符号表                     |
| 只改返回类型一定导致链接失败           | 普通非模板函数名称编码通常不含返回类型                   |
| 都用 C++20 就没有标准库 ABI 差异       | libstdc++ dual ABI 宏独立于 -std 选择                    |
| struct_size 验证能保护任意指针         | 读取该字段前，调用方就必须提供可访问的相应对象或约定头部 |

#### 性能分析

符号编码在编译、链接和相关加载处理阶段起作用，调用已经解析后的普通函数不会每次先反修饰名称。较长的符号名不能直接说明热路径调用较慢。

接口设计会影响优化机会。窄 C 入口或不透明句柄可减少公开布局依赖，但可能增加一次间接访问、边界检查或数据复制；跨组件可见性、是否使用 LTO、调用能否内联都会改变生成代码。hidden 属性可能让编译器和链接器利用组件内绑定信息，具体收益仍要看目标与构建结果，不能承诺固定周期数。

比较接口方案时固定编译器、标准库、链接选项和消息批量，分别测单次调用与批量调用。记录吞吐和端到端 p50/p99/p99.9，包含参数准备、分配与回收；不要只计一个空函数。若初始化包含动态符号解析或首次调用开销，应与稳态运行分开记录。本示例未做性能测量，也没有使用其 `-O0` 符号观察结果评价性能。

#### Quant/Low-Latency 场景

行情解码库、风控组件与交易网关可能由不同团队独立发布。接口若直接传递 `std::string`、容器或暴露类布局，升级时就要协调更多构建配置。窄入口可以采用已约定的字段结构或字节视图，传递不透明句柄时则明确创建、调用和销毁由哪一侧负责。

单笔调用量很大时，可以用批量接口分摊边界成本。批量失败必须说明已处理前缀、输出有效范围和重试规则；版本拒绝应发生在读取不支持字段之前。这样才能在组件升级后区分“接口不匹配”“业务拒绝”和“暂时无法接收”，避免把错误状态当成功发送。

排障时保留构建标识、目标架构、接口版本与实际加载库版本。对 `undefined reference`，先比对原始引用与定义，再反修饰检查作用域、参数和 ABI tag；同时确认依赖是否参与链接、目标架构是否一致、动态符号是否公开。头文件一致但实际库文件来自另一发布版本，也是需要排查的具体路径。

#### 相关专题

- 对象生命周期与布局：公开结构体的大小、对齐和借用有效期构成接口前提。
- RAII 与异常安全：跨边界时明确失败后的资源清理与提交状态。
- move 与值类别：同一工具链内的对象转移，仍须符合源状态与目标所有权契约。

#### 分层面试题

先说明目标平台和构建配置，再判断是哪一层接口不一致。工程题需要给出可以核对的符号证据，以及版本、所有权和错误处理的具体约定。

### 配套代码示例

文件：`abi-name-mangling.cpp`

~~~~cpp
#include <cassert>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <limits>
#include <type_traits>

#if !defined(__linux__) || !defined(__x86_64__) || !defined(__GNUC__)
#error "This ABI inspection demo targets Linux x86-64 with a GNU-compatible compiler."
#endif

#define ABI_EXPORT __attribute__((visibility("default")))
#define ABI_HIDDEN __attribute__((visibility("hidden")))

namespace abi_demo {
unsigned scale(unsigned value) noexcept { return value * 2U; }
double scale(double value) noexcept { return value * 2.0; }
} // namespace abi_demo

namespace {
unsigned local_adjust(unsigned value) noexcept { return value ^ 0x5aU; }
} // namespace

extern "C" ABI_HIDDEN unsigned abi_hidden_probe(unsigned value) noexcept {
    return local_adjust(value);
}

struct AbiRequestV1 {
    std::uint32_t abi_version;
    std::uint32_t struct_size;
    std::int32_t left;
    std::int32_t right;
};

static_assert(std::is_standard_layout_v<AbiRequestV1>);
static_assert(std::is_trivially_copyable_v<AbiRequestV1>);
static_assert(sizeof(AbiRequestV1) <= std::numeric_limits<std::uint32_t>::max());

enum AbiStatus {
    abi_ok = 0,
    abi_bad_argument = 1,
    abi_bad_version = 2,
    abi_bad_size = 3,
    abi_out_of_range = 4
};

// Non-null arguments must point to live, accessible objects of the declared types.
// struct_size is a version contract, not a check for arbitrary pointer validity.
// No ownership is transferred. On failure, *result is unchanged.
extern "C" ABI_EXPORT int abi_sum_v1(const AbiRequestV1* request,
                                     std::int32_t* result) noexcept {
    if (request == nullptr || result == nullptr) {
        return abi_bad_argument;
    }
    if (request->abi_version != 1U) {
        return abi_bad_version;
    }
    if (request->struct_size != sizeof(AbiRequestV1)) {
        return abi_bad_size;
    }
    const auto sum = static_cast<std::int64_t>(request->left) + request->right;
    if (sum < std::numeric_limits<std::int32_t>::min() ||
        sum > std::numeric_limits<std::int32_t>::max()) {
        return abi_out_of_range;
    }
    *result = static_cast<std::int32_t>(sum);
    return abi_ok;
}

int main() {
    assert(abi_demo::scale(6U) == 12U);
    assert(abi_demo::scale(1.25) == 2.5);
    assert(abi_hidden_probe(0U) == 0x5aU);

    AbiRequestV1 request{1U, static_cast<std::uint32_t>(sizeof(AbiRequestV1)), 20, 22};
    std::int32_t result = -77;
    assert(abi_sum_v1(&request, &result) == abi_ok && result == 42);

    result = -77;
    assert(abi_sum_v1(nullptr, &result) == abi_bad_argument && result == -77);
    assert(abi_sum_v1(&request, nullptr) == abi_bad_argument);

    request.abi_version = 2U;
    assert(abi_sum_v1(&request, &result) == abi_bad_version && result == -77);
    request.abi_version = 1U;
    request.struct_size = 0U;
    assert(abi_sum_v1(&request, &result) == abi_bad_size && result == -77);
    request.struct_size = static_cast<std::uint32_t>(sizeof(AbiRequestV1));

    request.left = std::numeric_limits<std::int32_t>::max();
    request.right = 1;
    assert(abi_sum_v1(&request, &result) == abi_out_of_range && result == -77);
    request.left = std::numeric_limits<std::int32_t>::min();
    request.right = -1;
    assert(abi_sum_v1(&request, &result) == abi_out_of_range && result == -77);
    request.left = -20;
    request.right = 22;
    assert(abi_sum_v1(&request, &result) == abi_ok && result == 2);

    std::cout << "request layout: size=" << sizeof(AbiRequestV1)
              << " align=" << alignof(AbiRequestV1)
              << " left-offset=" << offsetof(AbiRequestV1, left) << '\n';
    std::cout << "overloads, linkage and versioned boundary checks passed\n";
}
~~~~

### 面试问答

#### API 兼容与 ABI 兼容有什么区别？

API 描述源码层面的调用和语义；ABI 涉及已经编译的调用方与实现之间如何匹配符号、传递参数、解释布局并使用运行时。源码重新编译能通过，不代表旧二进制可以直接换库。ABI 兼容判断必须限定平台、工具链配置与接口版本。

#### C++ 重载函数为什么常对应不同的链接符号？

编译器完成重载决议后，需要在目标文件里区分具体实体。采用 Itanium C++ ABI 的工具链会把作用域、名称和相应类型信息编码进符号，例如 demo 的 unsigned 与 double 重载得到不同名称。这种编码格式由 ABI 约定，C++ 标准不规定通用的 _Z 拼写。

#### extern "C" 能为跨语言接口保证什么，不能保证什么？

它指定 C 语言链接；在本文 Linux GCC 环境中，函数名不使用普通 C++ 重载编码。它不会把 C++ 类型自动变成 C 数据结构，也不统一所有平台的调用约定、标准库布局和分配器。其他语言还需要匹配的 FFI 声明、数据表示、生命周期与错误协议。

#### c++filt 把符号还原成可读名称后，目标文件发生变化了吗？

没有。它把输入名称按所选编码方式解码后输出可读文本，不修改目标文件，也不改变程序的链接方式。调试时应同时保留原始符号，用于精确比对消费者引用和提供者定义。解码结果也不能恢复类型的完整内存布局。

#### ELF 中 GLOBAL HIDDEN 与 LOCAL DEFAULT 是同一回事吗？

不是。GLOBAL/LOCAL 是符号绑定属性，HIDDEN/DEFAULT 是可见性属性。目标文件中的 hidden 全局符号仍可供组成同一组件的目标文件解析，但不会按名称向其他组件公开。匿名命名空间函数通常对应局部符号；nm 的大写 T 本身不足以判断动态导出。

#### 普通非模板函数只改返回类型，链接符号一定会改变吗？

在本文采用的 Itanium C++ ABI 规则下，普通非模板函数名称通常不编码返回类型，因此符号可能不变。两边声明若已不一致，链接成功也不能证明调用合法。模板函数等编码上下文有不同规则，不能概括成所有函数都不编码返回类型。

#### Linux x86-64 下能把“前六个参数用整数寄存器”当成完整调用约定吗？

不能。System V AMD64 psABI 先按类型分类，INTEGER 类使用相应通用寄存器序列，浮点类使用向量寄存器，部分值在栈上传递。返回对象还可能需要隐藏的结果地址。应先确定签名和分类，再解释寄存器与栈；这些规则不能推广到 Windows x64。

#### 给接收 std::string 的函数加 extern "C"，能让 C 调用方直接使用吗？

不能。函数名可以使用 C 链接，但 std::string 的类型、布局和构造析构仍是 C++ 接口。C 调用方无法仅凭链接名称建立合法对象。可另设指针加长度的借用接口，或提供不透明句柄及创建销毁函数，同时约定编码、有效期和线程使用条件。

#### 链接错误出现 std::__cxx11 或 abi:cxx11，为什么不能只调整 -std=c++20？

这可能来自 libstdc++ 新旧 ABI 选择不一致。_GLIBCXX_USE_CXX11_ABI 控制头文件使用哪一套声明，该选择与 -std 语言模式独立。应核对所有组件的构建配置和实际库版本，再重建兼容组合；该错误线索也不能替代完整诊断。

#### 两个库对同名结构体的 sizeof 不同，为什么链接器可能仍然通过？

普通 ELF 符号匹配不会逐字段验证调用双方对结构体的理解。用户类型名称相同，并不意味着成员偏移、大小或标准库成员布局相同。调用方传入的对象可能被另一侧按错误布局解释，所以要维持共同头文件、ABI 配置与跨版本二进制测试，不能只比符号名。

#### 插件请求结构体增加字段时，怎样设计版本检查而不越界读取旧调用方的对象？

先约定最小可访问头部，再检查版本与长度，仅访问调用方明确提供且双方约定的字段；必要时保留 v1 并新增 v2 入口。demo 只接受完整 V1 对象及精确大小，不是通用前缀扩展协议。size 字段也不能验证任意指针真实可访问，调用方仍承担指针与生命周期前置条件。

#### 动态库返回一段分配的内存，谁应该负责释放？

接口必须明确拥有者和匹配的释放操作。可由库提供对应 release/destroy，或让调用方提供缓冲区及容量，从而避免猜测另一组件的分配器。不能笼统声称所有跨库释放都非法，但不同运行时、分配器或对象布局会使配对出错；库还必须在清理操作完成前保持可用。

#### 面向多种语言的组件入口应如何处理 C++ 异常？

应在 C++ 边界内捕获并转换为约定的错误状态，同时保证清理与输出状态；回调方向也要遵循同样规则。extern C 不会自动禁止异常，noexcept 则会在异常逃出时终止程序。兼容 C++ ABI 的组件可以设计跨库异常，但不能把这种能力当成通用跨语言契约。

#### 遇到 undefined reference，怎样有顺序地判断是否为 ABI 不一致？

先保留原始缺失符号，比较调用方未定义项和提供方定义项，再反修饰检查参数、作用域与 ABI tag。核对目标架构、实际链接输入、库顺序或依赖配置，以及动态符号的可见性和版本。找到近似名称不等于找到相同符号，也不能把所有缺失定义都归因于 ABI。

#### 低延迟组件为什么可能采用窄 C 入口或不透明句柄，它们有什么代价？

窄入口可以减少暴露的 C++ 布局与运行时依赖，不透明句柄让实现对象独立演进；代价可能是间接访问、边界检查、数据复制和更少的内联机会。应固定批量大小与所有权方案，测端到端吞吐和尾延迟；需要独立升级时，可用批量接口分摊调用成本，同时保留版本和失败契约。

## move 与值类别：从表达式到资源转移

### 专题说明

#### 30 秒面试回答

值类别决定表达式如何参与引用绑定和重载选择。`std::move(x)` 对对象产生保留 `const` 的 xvalue；实际资源转移由选中的构造或赋值操作完成。命名的 `T&&` 变量作为表达式仍是左值，转发引用要用 `std::forward<T>` 保留调用者类别。移动后应遵守类型的状态约定，不能假设资源已清空；返回局部值通常直接写 `return local`，保留 NRVO 的机会。

本文以 C++20 草案 N4861 为依据；C++17 引入的同类型 prvalue 直接构造语义在此适用，不套用 C++23 的隐式移动规则。

#### 核心概念

每个表达式恰好属于 lvalue、xvalue、prvalue 中的一类。glvalue 包含 lvalue 和 xvalue，表示可确定对象、位域或函数身份的表达式；rvalue 包含 prvalue 和 xvalue。这两个集合在 xvalue 处相交。值类别定义

下表假设 `x` 是一个 `T` 对象，`r` 的声明为 `T&& r = std::move(x)`，`f()` 按值返回 `T`。

| 表达式         | 值类别  | 解释                                                   |
| -------------- | ------- | ------------------------------------------------------ |
| `x`、`r`       | lvalue  | 通过名字指代对象，`r` 的声明类型不改变这一点           |
| `std::move(x)` | xvalue  | 指代原对象，允许匹配接受右值的重载                     |
| `T{}`、`f()`   | prvalue | 用于初始化结果对象；不应一律想象为先复制出来的临时对象 |
| `42`           | prvalue | 计算一个值；不需要拥有可观察的对象身份                 |

“能否放在等号左侧”无法完整判断值类别，`const` 左值不能被修改，用户自定义的赋值操作也可能接受右值对象。类型、值类别和生命周期应分别分析：一个 xvalue 可以指代尚会生存很久的局部对象。

对 `decltype` 还要区分语法。`decltype(r)` 对未加括号的名字取得声明类型 `T&&`；`decltype((r))` 按表达式类别得到 `T&`。demo 用静态断言检查这一区别。decltype 规则

#### 原理深入

##### 转换后仍需选择重载

`std::move` 的返回类型是 `remove_reference_t<T>&&`，语义相当于对应的 `static_cast`。它不会分配、清空对象或调用移动构造。`T&& alias = std::move(x)` 只是建立引用；直到用该表达式初始化另一个 `T`，才进入构造函数重载选择。move 与 forward 的规范

若类型同时提供常见的 `T(const T&)` 和 `T(T&&)`，非 `const` 右值通常选择后者。`const T` 经 `std::move` 得到 `const T&&`，不能绑定会丢弃 `const` 的 `T&&`，可用的复制构造便可能胜出。没有可行候选时是编译错误，不能把“移动失败就复制”当作无条件规则。

##### 转发引用保留调用者的选择

对函数模板 `template<class T> void relay(T&& value)`，当 `T` 由本次调用推导时，左值实参 `U` 使 `T` 推导为 `U&`。引用折叠规定只要参与折叠的一方是左值引用，结果就是左值引用；`U&& &&` 才折叠为 `U&&`。右值实参则通常令 `T` 为 `U`，形参类型为 `U&&`。模板推导、引用折叠

函数体里的名字 `value` 始终是左值。`std::forward<T>(value)` 根据推导出的 `T` 返回相应引用，让下一层重载保留调用者的左右值属性。这里不恢复 prvalue：prvalue 实参经引用参数转发后，表达式是 xvalue。无条件写 `std::move(value)` 会允许从传入的左值中取走资源，改变包装函数的调用约定。

`const T&&` 不是上述转发引用。类模板中已经确定的 `T` 用于普通成员形参 `T&&` 时，也不能仅因为出现 `&&` 就称为转发引用。这里讨论的是参数转发，不涵盖花括号初始化列表等无法按该形式直接推导的实参。

##### 返回值构造有两种不同边界

按值返回 `T` 时，`return T{...}` 的同类型 prvalue 直接初始化结果对象。demo 中 `Immovable` 删除复制和移动构造，仍可由 `make_prvalue()` 返回并初始化变量；其析构函数仍须满足适用的可访问性要求。这个结论来自初始化语义，不能只用“优化器会省掉移动”解释。C++20 初始化规则

`return local` 若返回同类型、非 `volatile`、具有自动存储期的具名局部对象，且该对象不是函数形参或异常处理形参，可以应用 NRVO。NRVO 是允许的优化，未应用时仍须有合法的构造路径。本文这种普通非 `const` 局部变量按 C++20 隐式移动规则参与重载选择。`return std::move(local)` 不再满足具名对象表达式的 NRVO 条件，通常徒增一次移动。复制消除条件

这里的直接构造示例使用完整对象，不将结论推广到基类等潜在重叠子对象。返回引用也不属于返回值优化：返回对局部对象的引用会留下生命周期问题。

#### 数据结构/系统内部实现

##### 资源所有者的状态变化

以持有堆缓冲区的对象为例，移动构造可以接管指针、长度和容量，并让源对象进入类定义的可用状态。若对象持有内联数组，移动可能仍要逐元素处理。语言不会替用户定义类发明资源转移协议。

默认化移动构造对基类和成员逐个执行相应初始化。普通原始指针成员只是复制指针值；内联缓冲区加“指向自身缓冲区的指针”若直接默认移动，目标指针可能还指着源对象。可用偏移量表示位置，或者在自定义移动中重建指针。相关不变量必须覆盖复制、移动和赋值路径。成员移动规则

用户声明复制构造、复制赋值、移动赋值或析构函数，会阻止隐式声明移动构造；`~T() = default` 也属于用户声明。维护资源类时先检查现有特殊成员，能由 `unique_ptr` 等成员管理资源时，尽量让编译器生成外层操作。确需自定义时，要确认每个操作的源状态与目标旧资源处理。

##### 移动后的对象仍受操作前置条件约束

标准库类型成功被移动后，除非另有规定，处于有效但未指定状态：不变量仍成立，具体值不能随意预测。可以调用没有额外前置条件的操作，例如 `string::empty()`、`clear()` 或赋新值；调用 `front()` 前应先检查非空。“未指定”允许实现保留不同的值，不等同于未定义行为。标准库移动后状态

某些类型给出更强后置条件。`unique_ptr` 的移动构造会使源指针为空，demo 因而可以断言 `!owner`；对 `string` 不作同样断言。unique_ptr 移动构造

用户定义类型应自行写清契约。demo 的 `Trace` 移动构造把源值设为 `-1`，这是本类型的实现约定；它的默认化移动赋值只赋值整数成员，不会把源值改为 `-1`。移动赋值还需要处理目标旧资源和自移动；标准库的有效但未指定要求不自动替自定义类证明安全。

##### noexcept 如何影响扩容路径

`vector::reserve` 需要扩容时，要把已有元素构造到新存储中。若复制失败，旧元素通常还可保留原值；若先移动了一批元素，后面的移动又失败，旧值就可能难以恢复。因此可复制但移动可能抛异常的元素，常见实现会选择复制。标准规定的是容量、复杂度与异常效果，并不要求实现内部必须调用某个 helper。reserve 的规范

`std::move_if_noexcept(x)` 在“移动构造可能抛异常且可以复制构造”时返回 `const T&`，否则返回 `T&&`。不可复制时，它仍可能返回会触发抛异常移动的引用。对于不可 CopyInsertable 的元素，`reserve` 的无效果保证排除了其移动构造抛异常的情形；调用方不能承诺失败后每个业务值都保持原样。

`noexcept` 必须反映真实实现。异常逃出不抛异常的函数会调用 `std::terminate`；把会失败的分配路径随意标成 `noexcept` 会改变故障处理方式。普通重载决议也不会因移动函数缺少 `noexcept` 就自动改选复制。异常说明

#### C++ runnable demo

程序先核对命名右值引用、转发和 `const` 的重载行为，再测试 `move_if_noexcept`、资源所有权与返回值构造。`Trace` 只携带一个整数，用构造计数解释操作路径；它不是字符串或缓冲区的性能模型。`Risky` 的移动签名允许抛异常，但函数体不注入异常，本示例不验证容器的失败回滚。

```cpp include=examples/move-value-categories.cpp

```

在支持 C++20 的 GCC 或 Clang 环境编译运行：

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/move-value-categories.cpp -o /tmp/move-demo
/tmp/move-demo
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror -fno-elide-constructors examples/move-value-categories.cpp -o /tmp/move-no-elide
/tmp/move-no-elide
```

`-fno-elide-constructors` 是这些编译器的实验开关，用来观察可选消除；它不会把 C++17 起的同类型 prvalue 初始化改回需要复制的语义。`Immovable` 在两次编译中都应通过。

成功输出包含 `explicit construction: copies=1 moves=1` 和最后一行 `value categories, forwarding, ownership and return checks passed`。`named return` 的计数取决于是否做 NRVO；两种 `reserve` 计数只用于记录库实现的选择，程序不对它们作精确次数断言。扩容以 `capacity() + 1` 为请求值，避免把初次 `reserve(2)` 误解为容量必定恰好为 2。

测试覆盖正常移动、从 `const` 复制、源对象复用和不可移动对象的直接构造。不执行悬空引用访问，不模拟异步队列，也不提供延迟数字。

#### 高频追问

##### 转发引用能延长临时对象的生命周期吗？

局部声明 `auto&& r = std::string{"x"}` 直接绑定临时对象，适用生命周期延长；换成 `auto&& r = std::move(std::string{"x"})`，临时对象绑定到函数的引用形参，只生存到包含该调用的完整表达式结束。`move` 返回引用不能把寿命延长继续传给 `r`。分号之后再访问已销毁的字符串会产生未定义行为。临时对象的生命周期及例外

同样，包装函数若通过 `decltype(auto)` 返回 `std::forward<T>(value)`，调用者必须分析底层对象由谁持有、何时销毁。完美转发只保留类型与类别信息，不承担生命周期管理。

##### 能从右值构造，就一定存在移动构造函数吗？

`is_move_constructible_v<T>` 检查用 `T&&` 实参构造 `T` 是否可行。只有 `T(const T&)` 的类型也可得到 `true`。构造 trait 的定义

若显式声明 `T(T&&) = delete`，这个重载可以先被选中，再使程序不合法；不能期望编译器再退回复制。被定义为删除的默认化移动构造另有忽略该候选的规则。demo 分别检查了 `CopyOnly` 和 `DeletedMove`。

##### 接收所有权的接口为什么还要讨论失败？

按值形参在进入函数体前就要构造。调用者传入右值后，即使函数随后发现队列已满，资源也可能已经转移到参数。`T&&` 形参的绑定本身不转移资源，可以让函数在确认能接收后才移动；但是否这样实现，要由接口契约保证。只读借用常用 `const T&`，要保存独立副本时则需明确复制。

#### 容易答错的点

| 说法                              | 修正与原因                                                      |
| --------------------------------- | --------------------------------------------------------------- |
| 加上 `std::move` 就会调用移动构造 | 转换后仍要重载决议；`const`、删除的候选、不可访问函数都影响结果 |
| `T&&` 变量每次使用都会自动移动    | 变量名表达式是左值，消耗参数时需明确转换                        |
| move 后对象必为空或不可再用       | 状态由类型契约规定；标准库默认是有效但未指定                    |
| 任意 `T&&` 都是转发引用           | 要检查模板推导位置与 cv 限定                                    |
| 返回局部对象要加 move 才快        | 对符合 NRVO 条件的局部对象，这样会失去 NRVO 资格                |
| `noexcept` 表示操作耗时恒定       | 它约束异常传播，不约束分配、析构和执行时间                      |
| 默认移动能正确迁移所有内部指针    | 指针值会被复制，自引用关系需由类设计维护                        |

#### 性能分析

先根据类型判断移动做了哪些工作。接管堆缓冲区可能只需有限个字段操作；内联数组移动仍要处理元素。移动赋值还可能释放目标已有资源，调用点的成本因此可能大于移动构造。容器扩容即使对每个元素都使用常数成本的移动，也仍要分配存储并处理已有元素；不能把某个元素的成本写成整个扩容操作的成本。

设计实验时固定消息大小分布、预留容量、分配器及编译器配置。将已有容量下的插入与触发扩容的插入分别记录，再测整体负载，避免只挑容易得到好结果的路径。构造次数、分配次数和复制字节数有助于解释机制；正式计时关闭 `std::cout` 等轨迹输出，并让结果被实际消费，检查优化后的代码是否仍执行预期工作。

报告吞吐和端到端 p50、p99、p99.9，保留预热、重复测量、硬件与标准库版本。若尾延迟出现在旧资源释放，应测从接收消息到回收完成的路径，而不只测 `std::move` 表达式。本文没有性能实测，示例输出不能提供通用加速倍数。

#### Quant/Low-Latency 场景

行情解析器可以把拥有原始字节的缓冲区交给后续处理阶段，减少重复保存同一载荷的机会。缓冲区被移动后，解析器不能继续依赖源对象的内容；持有其内联数据视图的其他字段还需检查是否失效。若数据来自共享接收环，单纯移动一个指针不会延长槽位寿命，仍要规定槽位何时能复用。

有界队列的 `try_push` 应明确失败时是否保留输入消息。为支持重试，可以先取得槽位并确认提交条件，再消耗输入；也可以在返回结果中交回未接收的所有权。若对象构造失败或队列关闭，必须能说明当前拥有者是谁，不能在返回 `false` 后默认重发一个已经被移动的消息。

消费者用移动赋值替换上一批数据时，旧缓冲区的析构可能发生在处理线程。若将旧资源交换到回收队列，可把释放工作移到别处，但回收队列本身需要容量和背压策略。移动语义也不建立线程间同步；生产者发布消息和消费者读取消息之间，仍需要符合内存模型的同步关系。

#### 相关专题

- RAII 与异常安全：先理解资源清理与提交边界，再判断移动失败后的状态承诺。
- vector：扩容与迭代器失效边界：继续检查元素搬移后的引用、指针和迭代器可用性。
- C++ memory model：跨线程交接所有权时，继续核对发布、可见性和对象复用。
- CPU cache / false sharing：移动减少复制后，检查队列元数据与回收计数是否仍造成共享写流量。

#### 分层面试题

先按表达式类型和值类别预测重载，再说明对象在调用前后的状态。L3 题需要给出接口失败语义、成本所在的路径和可验证的选择依据。

### 配套代码示例

文件：`move-value-categories.cpp`

~~~~cpp
#include <cassert>
#include <iostream>
#include <memory>
#include <string>
#include <type_traits>
#include <utility>
#include <vector>

template <bool NothrowMove>
struct Trace {
    inline static int copies = 0;
    inline static int moves = 0;
    int value;

    explicit Trace(int initial) : value(initial) {}
    Trace(const Trace& other) : value(other.value) { ++copies; }
    Trace(Trace&& other) noexcept(NothrowMove)
        : value(std::exchange(other.value, -1)) {
        ++moves;
    }
    Trace& operator=(const Trace&) = default;
    Trace& operator=(Trace&&) = default;

    static void reset() noexcept { copies = moves = 0; }
};

using Safe = Trace<true>;
using Risky = Trace<false>; // Potentially throwing signature; this body does not throw.

enum class Category { mutable_lvalue, const_lvalue, rvalue };

constexpr Category inspect(Safe&) { return Category::mutable_lvalue; }
constexpr Category inspect(const Safe&) { return Category::const_lvalue; }
constexpr Category inspect(Safe&&) { return Category::rvalue; }

template <class T>
constexpr Category relay(T&& value) {
    return inspect(std::forward<T>(value));
}

struct CopyOnly {
    CopyOnly() = default;
    CopyOnly(const CopyOnly&) = default;
};

struct DeletedMove {
    DeletedMove() = default;
    DeletedMove(const DeletedMove&) = default;
    DeletedMove(DeletedMove&&) = delete;
};

struct Immovable {
    int value;
    explicit Immovable(int initial) : value(initial) {}
    Immovable(const Immovable&) = delete;
    Immovable(Immovable&&) = delete;
};

Immovable make_prvalue() { return Immovable{73}; }

Safe make_named() {
    Safe local{91};
    return local; // NRVO is optional. The fallback move is valid.
}

template <class T>
void observe_reallocation(const char* label) {
    std::vector<T> values;
    values.reserve(2);
    values.emplace_back(10);
    values.emplace_back(20);
    T::reset();
    // reserve(3) might fit an implementation's larger initial capacity.
    assert(values.capacity() < values.max_size());
    values.reserve(values.capacity() + 1);
    assert(values.size() == 2);
    assert(values[0].value == 10 && values[1].value == 20);
    std::cout << label << " reserve: copies=" << T::copies
              << " moves=" << T::moves << '\n';
    // No assertion about the library's choice of relocation strategy.
}

int main() {
    Safe source{42};
    Safe&& alias = std::move(source);
    static_assert(std::is_same_v<decltype(alias), Safe&&>);
    static_assert(std::is_same_v<decltype((alias)), Safe&>);
    static_assert(std::is_same_v<decltype(std::move(source)), Safe&&>);
    static_assert(std::is_same_v<decltype(Safe{1}), Safe>);
    assert(&alias == &source && source.value == 42);
    assert(inspect(alias) == Category::mutable_lvalue);
    assert(inspect(std::move(alias)) == Category::rvalue);
    assert(relay(source) == Category::mutable_lvalue);
    assert(relay(std::move(source)) == Category::rvalue);
    assert(source.value == 42); // The selected overload only inspects the category.

    Safe::reset();
    Safe moved{std::move(source)};
    assert(moved.value == 42 && source.value == -1);
    assert(Safe::copies == 0 && Safe::moves == 1);
    const Safe fixed{7};
    static_assert(std::is_same_v<decltype(std::move(fixed)), const Safe&&>);
    Safe copied{std::move(fixed)};
    assert(copied.value == 7 && fixed.value == 7);
    assert(Safe::copies == 1 && Safe::moves == 1);
    assert(relay(fixed) == Category::const_lvalue);
    std::cout << "explicit construction: copies=" << Safe::copies
              << " moves=" << Safe::moves << '\n';

    static_assert(std::is_move_constructible_v<CopyOnly>);
    static_assert(!std::is_move_constructible_v<DeletedMove>);
    static_assert(std::is_nothrow_move_constructible_v<Safe>);
    static_assert(!std::is_nothrow_move_constructible_v<Risky>);
    static_assert(std::is_same_v<decltype(std::move_if_noexcept(source)), Safe&&>);
    Risky risky{55};
    static_assert(std::is_same_v<decltype(std::move_if_noexcept(risky)), const Risky&>);
    Risky::reset();
    Risky preserved{std::move_if_noexcept(risky)};
    assert(preserved.value == 55 && risky.value == 55);
    assert(Risky::copies == 1 && Risky::moves == 0);

    auto owner = std::make_unique<int>(12);
    auto destination = std::move(owner);
    assert(!owner && destination && *destination == 12);
    owner = std::make_unique<int>(13);
    assert(*owner == 13);

    std::string text = "market-data-payload";
    std::string received = std::move(text);
    assert(received == "market-data-payload");
    // No assertion about text.empty(): its value after the move is unspecified.
    text.clear();
    text = "reused";
    assert(text == "reused");

    auto direct = make_prvalue();
    assert(direct.value == 73);
    Safe::reset();
    auto named = make_named();
    assert(named.value == 91);
    std::cout << "named return: copies=" << Safe::copies
              << " moves=" << Safe::moves << '\n';

    observe_reallocation<Safe>("nothrow");
    observe_reallocation<Risky>("potentially throwing");
    std::cout << "value categories, forwarding, ownership and return checks passed\n";
}
~~~~

### 面试问答

#### lvalue、xvalue、prvalue 分类的是对象还是表达式？

分类的是表达式。同一对象可以由 lvalue 表达式 x 或 xvalue 表达式 std::move(x) 指代。三种基本类别互斥；glvalue 包含 lvalue 和 xvalue，rvalue 包含 prvalue 和 xvalue。

#### 声明 T&& r 之后，为什么表达式 r 是左值？

变量声明类型和表达式值类别分别判断。r 的声明类型是 T&&，但用名字 r 访问对象得到 lvalue，因此不能仅凭声明中的 && 选择移动重载。std::move(r) 对对象类型产生 xvalue。

#### 执行 std::move(x) 是否已经转移了 x 的资源？

单独调用只进行引用转换；对对象 x 得到保留 cv 限定的右值引用结果。是否转移资源取决于后续选中的构造、赋值或其他函数实现。仅绑定 T&& 引用不会构造新对象。

#### 对 const T 调用 std::move 为什么经常发生复制？

结果为 const T&&，不能绑定通常的 T(T&&)，因为该参数会丢弃 const。若存在可访问的 T(const T&)，它可绑定这个实参而执行复制。若也没有可用复制构造，初始化可能直接不合法；自定义 const T&& 重载另行分析。

#### 移动后的 std::string 可以读取或再次赋值吗？

成功移动后，除非另有规定，标准库对象处于有效但未指定状态。可以析构、赋新值、调用 empty 等无前置条件的操作；调用 front 前仍要确认非空。不能断言移动后的 string 必为空，也不能把未指定状态当成 UB。

#### 移动构造与移动赋值在目标对象状态上有什么区别？

移动构造初始化一个新对象；移动赋值修改已存在的对象，必须处理目标原来持有的资源。移动赋值即使不抛异常，也可能释放旧缓冲区或执行其他回收工作，不能只估算接管源资源的成本。

#### 模板中 T&& 与 std::forward<T> 如何共同保留调用者的值类别？

当 T 是当前调用推导的无 cv 限定模板形参时，T&& 可为转发引用。传入 U 左值时 T 推导为 U&，T&& 折叠为 U&；传入 U 右值时 T 为 U，形参为 U&&。形参名字仍是左值，forward<T> 按 T 恢复相应引用类别。const T&& 不属于此形式。

#### 只添加一个自定义析构函数，为什么可能使代码从移动变成复制？

用户声明的析构函数会阻止隐式声明移动构造，即使析构函数写成 = default。若复制构造仍可用，右值可绑定其 const T& 参数。优先让资源成员承担释放工作；确需自定义特殊成员时，逐项检查并显式声明需要的复制、移动操作。

#### is_move_constructible_v<T> 为 true 能证明 T 有移动构造函数吗？

不能。它检查能否用 T&& 实参构造 T，只有 T(const T&) 的类型也可能满足。显式删除 T(T&&) 则可能让该候选胜出后报错，不能一概认为会回退复制。被定义为删除的默认化移动构造有被重载决议忽略的特别规则。

#### C++20 中 return T{}、return local 和 return std::move(local) 有何区别？

返回同类型 prvalue 的第一种形式可直接初始化结果对象，不需要复制或移动构造。符合条件的具名局部变量可做 NRVO，但 NRVO 可选；未消除时按 C++20 隐式移动规则选择构造。对该局部变量显式 move 会失去 NRVO 资格，因此一般保留 return local。

#### move_if_noexcept 在什么条件下返回 const T&，这能禁止直接移动吗？

当 T 的移动构造可能抛异常且 T 可复制构造时，返回类型为 const T&，否则为 T&&。这是供调用者选择构造方式的辅助函数，不会禁止直接 std::move。普通重载决议不会仅因移动可能抛异常就自动选择复制。

#### 为什么 auto&& r = std::move(std::string{"x"}) 会留下悬空引用？

临时 string 绑定到 move 的引用形参，只生存到包含该调用的完整表达式结束。move 返回的引用不会把生命周期继续延长给 r；分号之后 r 悬空，随后通过它访问已销毁对象会出问题。直接写 auto&& r = std::string{"x"} 则适用局部引用的生命周期延长。

#### vector 扩容时，元素移动可能抛异常且不可复制，会影响什么工程承诺？

一部分旧元素若已被移走，后续移动失败就难以恢复原值。C++20 对 reserve 的无效果保证排除了不可 CopyInsertable 元素的移动构造抛异常情形，不能承诺失败后业务值完全不变。可改为真实不抛异常的移动、预留有界容量，或先用间接所有权构造待提交数据；分配失败仍需处理。

#### 接收并保存消息的接口应选择按值、const T& 还是 T&&？

按值接收再移动入成员，能统一复制左值和接收右值，但参数先构造，拒绝请求时也可能已经消耗调用者资源。const T& 适合借用或明确复制；T&& 表达允许消耗，函数体仍需显式移动。应根据是否总会接收、复制成本及失败时保留源对象的要求选择。

#### 怎样验证改成移动后确实降低了行情处理链路的延迟？

固定消息大小分布与容量策略，先检查分配、复制字节数和构造次数，再在关闭轨迹日志的版本测端到端吞吐及 p50/p99/p99.9。分别观察已有容量与扩容、接管新资源与释放旧资源的路径，记录编译器和标准库。不能用一次构造计数或单次计时推导加速倍数。

#### 含内联数组和指向该数组的指针的消息类型，默认移动有什么风险？

默认成员移动会移动数组元素，并复制指针值，目标指针仍可能指向源对象的内联数组。源对象销毁后就悬空。可以存偏移量、按目标数组重建指针，或限制对象移动；需要同时测试复制、移动、赋值与源对象销毁后的目标访问。

#### 有界队列的 try_push(std::move(message)) 返回失败后，如何保证仍能重试原消息？

std::move 本身不消耗消息，但 try_push 的实现可能已移动它。接口必须约定失败是否保留实参；实现应在拥有可提交槽位后再消耗资源，或把未接收的所有权返回给调用者。还要定义构造失败和关闭时的处理，不能只根据 bool 结果假设 message 内容未变。

#### 移动赋值已标 noexcept，为什么仍可能造成热路径尾延迟？

noexcept 只承诺异常不逃出函数。目标原有资源的析构或释放、成员自身的移动工作仍会执行，可能耗时。应测替换资源时的释放位置；需要延后回收时，可交换到待回收对象并交给受控回收流程，但必须为积压设置容量和背压。

## 对象生命周期与布局：存储、构造和借用边界

### 专题说明

#### 30 秒面试回答

存储提供空间，对象生命周期决定何时能按某个类型访问这块空间。通常要先取得大小和对齐合适的存储，再完成初始化；销毁对象与释放存储是两个动作。布局还要区分 `sizeof`、`alignof` 与成员偏移，标准布局不保证无填充，平凡可复制也不等于可以把任意外部字节当对象。复用存储前应结束旧对象的使用，并按新对象的创建规则处理指针与借用。

本文采用 C++20 草案 N4861，集中讨论完整对象与单槽存储。不展开 union 活跃成员、继承 ABI 或通用无锁内存回收，也不使用 C++23 的 `start_lifetime_as` 接口。

#### 核心概念

| 概念         | 回答的问题                         | 本文示例                              |
| ------------ | ---------------------------------- | ------------------------------------- |
| 存储         | 空间来自哪里、大小和对齐是否足够   | `alignas(Tracked)` 的字节数组         |
| 对象生命周期 | 哪个类型的对象已经创建、是否已销毁 | 单槽中先后构造的 `Tracked`            |
| 对象表示     | 对象占用哪些字节，包括哪些填充     | `Packet` 的 `sizeof` 字节             |
| 借用         | 指针或引用在何时允许访问目标       | `get()` 返回的指针在 `reset()` 前可用 |

存储期描述空间的持续时间，例如自动、静态、线程或动态存储期；同一块存储可以先后容纳多个对象。对象地址相同，不能单独证明生命周期连续或业务身份相同。

`sizeof(T)` 包含完整对象所需的空间与填充，`alignof(T)` 给出对齐要求。数组元素以 `sizeof(T)` 为步长排列，所以对象末尾也可能需要填充。类型的实际数值依赖实现，标准不会承诺 `double` 后的成员在某个固定偏移。sizeof、对齐要求

`standard-layout` 与 `trivially copyable` 是不同属性。前者限制布局相关的类特征，后者约束复制、移动及析构等特殊成员，并允许规定范围内的对象表示复制。demo 用两个反例类型检查“标准布局但不可平凡复制”和“平凡可复制但非标准布局”，避免用一个笼统的 POD 标签代替所需条件。类属性

#### 原理深入

##### 生命周期开始与结束

一般情况下，对象取得符合大小和对齐要求的存储，且初始化完成后，生命周期开始。平凡初始化也属于这套规则；即使标量对象已经在生命周期内，其未初始化的值也不能任意读取。对象处于构造或析构过程中时还有专门规则，不能把“完整对象初始化尚未结束”解释为构造函数不能访问成员。生命周期规则

类对象的生命周期在析构调用开始时结束；释放存储或按规则复用存储也可能结束生命周期。析构函数仍按构造与析构阶段的规则执行清理。`destroy_at(p)` 负责销毁现有对象，不负责归还它所占用的内存。对内嵌字节数组中的对象不能用普通 `delete`，因为该空间不是由相应的动态分配路径取得。destroy_at

demo 让字节数组承担存储，让 `object_` 记录槽位里是否有成功构造的对象。`reset()` 销毁后把指针清空；数组继续存在，下次 `emplace()` 可以在相同位置创建新对象。

##### 显式构造只在成功后提交状态

placement new 在指定位置创建对象，调用者先提供足够且正确对齐的存储。C++20 的 `std::construct_at` 对本文这种非数组类型提供相应的构造操作并返回新对象指针。示例中的 `reinterpret_cast<Tracked*>(storage_)` 只形成用于定位的指针；真正构造发生在 `construct_at` 内。construct_at、指针转换

如果构造抛异常，完整对象没有构造成功，调用方不能再对它调用析构。已完成构造的基类和成员会在展开时清理。`object_ = construct_at(...)` 只有右侧成功返回才赋值，因此失败后槽位仍为空，后续尝试不必假装销毁一个不存在的完整对象。构造异常处理

##### C++20 隐式对象创建的范围

C++20 为某些指定操作增加了隐式创建对象的规则：这些操作可在指定区域创建使后续行为有定义的一组 implicit-lifetime 对象。标量类型和符合相应类规则的类型在此范围内；这不意味着所有类都能跳过构造。若外层对象包含非 implicit-lifetime 子对象，该子对象的生命周期不会因此自动开始。隐式创建与子对象边界

例如 `malloc` 不调用用户构造函数，但可以为 demo 中只含两个 `int` 的 `Pair` 隐式创建对象。程序先检查分配失败，再给两个成员赋值，最后读取已赋值的数据。不能把这个结论搬到未构造的 `std::string` 上。C 分配函数

开始 `char`、`unsigned char` 或 `std::byte` 数组的生命周期，以及规范指定的 `memcpy`、`memmove` 等操作，也有相关隐式创建语义。单独的 `reinterpret_cast` 不属于创建任意对象的通行证；还须分析触发创建的操作、类型和子对象是否满足规则。本文对有自定义构造和非平凡析构的 `Tracked` 始终显式构造。对象模型、字节复制函数

#### 数据结构/系统内部实现

##### 单槽状态与所有权

`OneSlot` 有固定字节数组和一个指针。指针为空表示没有成功构造的 `Tracked`，非空表示本槽位负责销毁该对象。它不是通用内存池，不提供并发访问、多个元素或异构对象存储。

| 原状态 | 操作         | 结果                         |
| ------ | ------------ | ---------------------------- |
| 空     | 构造成功     | 保存新对象指针，状态变为占用 |
| 空     | 构造抛异常   | 保持空，不调用完整对象析构   |
| 占用   | 再次 emplace | 拒绝请求，已有对象保持原值   |
| 占用   | reset        | 销毁一次，指针清空           |
| 空     | reset        | 保持空，不重复销毁           |
| 任意   | 槽位析构     | 仅清理仍然存活的对象         |

该类禁止复制，也不生成移动操作。成员指针指向自身存储，直接按成员复制或移动会使新槽位保存旧槽位的地址。支持移动需要单独设计元素转移、失败时的状态和旧借用的失效规则；普通可空值通常可以交给 `std::optional<T>` 管理。选择接口时仍要核对语义：`optional::emplace` 会销毁已有值，本例则在占用时拒绝请求。optional 的生命周期管理

##### 复用地址后的指针

旧对象被新对象透明替换时，原指针、引用或名字可以自动指代新对象。demo 满足一个窄而明确的情形：同类型、非 `const` 的完整对象，存储精确重叠，新对象已成功构造。它允许在第二次构造之后检查 `first->value == 22`；第一次销毁与第二次构造之间绝不读取 `*first`。透明替换条件

基类子对象和带 `[[no_unique_address]]` 的成员属于潜在重叠子对象，不能直接套用这个简化情形。若要使用 `std::launder`，前提仍是该地址已有生命周期内、类型相似的对象，且返回指针不能扩大原指针可到达的存储范围。它不构造对象，也不修复不足的大小、对齐或越界。launder 的前置条件

工程接口不宜把“同地址的新对象”当成旧借用自然续期。旧订单被销毁后，地址上的新订单拥有不同业务身份；句柄要另行约定代际或所有权。示例使用旧指针仅为验证透明替换规则。

##### 布局保证与实现输出

对 demo 的标准布局 `Packet`，第一个非位域成员位于对象起始地址。同一访问控制下的非零大小成员依声明顺序排列，中间可以有填充。C++20 不为不同访问控制的数据成员提供相同的顺序保证，不能借用更新标准的规则补充本章结论。成员布局

`offsetof` 用于这里的标准布局类型，并避开位域。对非标准布局类使用它属于有条件支持；能被一个编译器接受，不代表所有实现都必须接受。`Packet` 与 `ReorderedPacket` 的大小只输出观察值，不断言重排一定减少字节。offsetof 的条件

对象表示包含不参与值表示的填充。对适用的 trivially copyable 对象，可保存字节再恢复其值，也可按规范在两个同类型对象间复制表示。这个保证不负责解释外部报文、复制指针所指的资源，或提供成员值的字节级相等判定。对象表示复制

#### C++ runnable demo

程序首先输出两种字段顺序的布局，使用类型 trait 和 `offsetof` 检查可移植关系。随后通过字节数组保存并恢复一个已初始化的 `Packet`，演示 C++20 `malloc` 对简单类型的隐式创建，最后运行单槽的正常、拒绝、失败和复用路径。

```cpp include=examples/object-lifetime-layout.cpp

```

在支持 C++20 的编译器上编译运行：

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/object-lifetime-layout.cpp -o /tmp/lifetime-demo
/tmp/lifetime-demo
g++ -std=c++20 -O1 -g -Wall -Wextra -Wpedantic -Werror -fsanitize=address,undefined -fno-omit-frame-pointer examples/object-lifetime-layout.cpp -o /tmp/lifetime-san
/tmp/lifetime-san
```

成功时末两行应为：

```text
attempts=4 constructed=3 destroyed=3 live=0
layout, representation and lifetime checks passed
```

前两行的大小、对齐和偏移由当前平台决定。`attempts` 包含一次注入的构造失败；占用槽位时的拒绝发生在调用构造之前，因此不增加尝试计数。最后一次成功构造交给 `OneSlot` 析构清理，最终成功构造数与析构数相等。

示例没有执行任何“销毁后继续读取”的反例，也不比较填充字节。它只管理一个固定类型，采用不抛异常的析构，不能代替通用 allocator、对象池或并发回收实现。

#### 高频追问

##### 为什么不能用 memset 把任意对象变为空状态？

全零字节不一定是类型期望的状态。含资源所有权或内部不变量的类需要通过自己的初始化和修改接口建立状态；即使类型可平凡复制，也不能反推任意位模式都有效。本文的字节复制从一个已正确初始化的对象取表示，再恢复同类型对象，没有用外部随机字节构造语义值。

##### 手工调用局部对象析构后，离开作用域还会怎样？

对会被自动析构的非平凡对象，若提前结束生命周期，必须在原本隐式析构发生前让原类型对象重新占据该位置，否则违反生命周期规则。异常退出也必须满足条件。自管槽位使用字节数组作为存储，再由独立状态决定是否销毁，可以避开把普通局部 `T` 的自动析构与手动析构混在一起。存储复用与隐式析构

##### 标准布局能否直接当协议结构体发送？

还需处理字段编码、整数宽度、字节序、填充与版本兼容。`sizeof` 相同也不能证明字段意义一致。普通网络路径可以按协议字段编码到字节缓冲区，再在接收方解码到已构造对象；若使用固定 ABI 的进程间协议，应把编译器、目标平台和布局断言纳入独立兼容契约。

#### 容易答错的点

| 错误判断                           | 修正                                                |
| ---------------------------------- | --------------------------------------------------- |
| 内存还没归还，原对象就仍可读取     | 对象可能已经销毁；空间存在不保证对象存活            |
| 有了 alignas 就完成构造            | 对齐只满足存储条件，初始化与生命周期仍需分析        |
| 平凡可复制意味着所有字节组合都有效 | 保证针对规定范围内的表示复制，不能随意解释输入字节  |
| 标准布局必然没有填充               | 可以存在内部和末尾填充，offsetof 给出当前实现的偏移 |
| launder 能把任意地址变成活对象     | 目标对象必须已经在生命周期内，且满足可达性条件      |
| 构造失败也要析构完整对象           | 只清理已经成功构造的子对象；完整对象析构不被调用    |
| 地址复用说明旧句柄仍是同一业务对象 | 语言允许的访问与订单等业务身份要分别判断            |

#### 性能分析

字段重排可能减少填充，提高数组存储密度；收益仍取决于访问模式。只读取少数字段的扫描，可以比较数组中每项的完整结构与分离字段的表示；同时更新多个字段的路径，则需要观察拆分后增加的访问。对外暴露布局的类型还要计算 ABI 变更成本。

过度紧凑的布局可能使用编译器扩展，并把原本自然对齐的字段放到未对齐位置。不同处理器与编译器的生成代码会不同；某条指令能执行未对齐加载，也不能替 C++ 类型访问规则补上保证。不要把打包属性当作通用解析方案。

单槽复用省去了每次为槽位获取存储的步骤，但 `T` 的构造、析构仍可能分配或释放其他资源。通用对象池还要付出空闲槽管理、容量预留和同步成本。比较时固定对象数量、工作集、构造工作与线程布局，分别记录分配数、吞吐和端到端 p50/p99/p99.9。本文没有性能测量，`sizeof` 输出和构造计数只验证布局与状态路径。

Sanitizer 适合发现部分越界、释放后使用和对齐错误，不能证明每个对象生命周期用法都符合标准。同一分配内的复用仍需根据状态机审查，尤其要检查借用是否跨过销毁与重建。

#### Quant/Low-Latency 场景

行情接收缓冲区通常会循环复用。下游保存 `span`、指针或视图时，需要知道生产者何时能覆盖对应区域；移动一个视图不会转移底层存储所有权。解析流程应先检查长度，再按协议解释字段，并把借用结束点与缓冲区归还联系起来。

订单对象池可能让同一槽位先后装入不同订单。索引加代际编号可用于发现过期句柄，但应规定编号回绕和验证失败的处理。多线程下，检查代际之后到访问结束之前仍要保护对象存活；可采用覆盖借用期间的锁、独占所有权交接或经过验证的回收协议，不能仅依赖一个原子占用标志。

延后回收能让读者完成访问，但会增加未归还槽位数。容量耗尽时，应明确拒绝、排队或其他背压行为，并记录积压；不能为了继续接收新消息覆盖仍被借用的对象。本章单槽示例没有并发同步，不能直接放入多线程行情链路。

#### 相关专题

- RAII 与异常安全：用资源所有者封装构造失败与清理责任。
- move 与值类别：区分对象转移、内部指针和源对象状态。
- vector 失效边界：观察存储搬移、元素销毁与借用失效之间的关系。
- C++ memory model：跨线程发布和复用对象时，需要补充可见性与存活保护的证明。

#### 分层面试题

回答时先指出存储在哪里、当前是否有活对象，再检查对齐、访问类型和借用期限。工程题还需要说明构造失败、容量耗尽和旧句柄访问各自如何处理。

### 配套代码示例

文件：`object-lifetime-layout.cpp`

~~~~cpp
#include <array>
#include <cassert>
#include <cstddef>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <memory>
#include <new>
#include <stdexcept>
#include <type_traits>

struct Packet {
    char kind;
    double price;
    unsigned quantity;
};

struct ReorderedPacket {
    double price;
    unsigned quantity;
    char kind;
};

struct StandardLayoutOnly {
    int value;
    ~StandardLayoutOnly() {} // A non-trivial destructor prevents trivial copyability.
};

class TriviallyCopyableOnly {
public:
    int visible;
    TriviallyCopyableOnly(int first, int second) : visible(first), hidden_(second) {}
    int hidden() const noexcept { return hidden_; }

private:
    int hidden_;
};

static_assert(std::is_standard_layout_v<Packet>);
static_assert(std::is_trivially_copyable_v<Packet>);
static_assert(std::is_standard_layout_v<StandardLayoutOnly>);
static_assert(!std::is_trivially_copyable_v<StandardLayoutOnly>);
static_assert(std::is_trivially_copyable_v<TriviallyCopyableOnly>);
static_assert(!std::is_standard_layout_v<TriviallyCopyableOnly>);
static_assert(offsetof(Packet, kind) == 0);
static_assert(offsetof(Packet, kind) < offsetof(Packet, price));
static_assert(offsetof(Packet, price) < offsetof(Packet, quantity));
static_assert(offsetof(Packet, quantity) + sizeof(unsigned) <= sizeof(Packet));
static_assert(sizeof(Packet) % alignof(Packet) == 0);
static_assert(alignof(Packet) >= alignof(double));

struct alignas(std::max_align_t) Tracked {
    inline static int attempts = 0;
    inline static int constructed = 0;
    inline static int destroyed = 0;
    inline static int live = 0;
    int value;

    explicit Tracked(int initial, bool fail = false) : value(initial) {
        ++attempts;
        if (fail) {
            throw std::runtime_error("injected construction failure");
        }
        ++constructed;
        ++live;
    }

    Tracked(const Tracked&) = delete;
    Tracked& operator=(const Tracked&) = delete;

    ~Tracked() noexcept {
        assert(live > 0);
        --live;
        ++destroyed;
    }
};

class OneSlot {
public:
    OneSlot() = default;
    OneSlot(const OneSlot&) = delete;
    OneSlot& operator=(const OneSlot&) = delete;

    ~OneSlot() { reset(); }

    Tracked* emplace(int value, bool fail = false) {
        if (object_ != nullptr) {
            throw std::logic_error("slot occupied");
        }
        // The cast locates storage. construct_at creates and initializes Tracked.
        object_ = std::construct_at(reinterpret_cast<Tracked*>(storage_), value, fail);
        return object_;
    }

    void reset() noexcept {
        if (object_ != nullptr) {
            std::destroy_at(object_);
            object_ = nullptr;
        }
    }

    Tracked* get() noexcept { return object_; }

private:
    alignas(Tracked) std::byte storage_[sizeof(Tracked)];
    Tracked* object_ = nullptr;
};

static_assert(alignof(OneSlot) >= alignof(Tracked));
static_assert(!std::is_copy_constructible_v<OneSlot>);
static_assert(!std::is_move_constructible_v<OneSlot>);

void check_layout_and_bytes() {
    std::cout << "Packet: size=" << sizeof(Packet) << " align=" << alignof(Packet)
              << " offsets=" << offsetof(Packet, kind) << ',' << offsetof(Packet, price)
              << ',' << offsetof(Packet, quantity) << '\n';
    std::cout << "ReorderedPacket: size=" << sizeof(ReorderedPacket)
              << " align=" << alignof(ReorderedPacket) << '\n';

    Packet original{'B', 100.25, 7};
    std::array<std::byte, sizeof(Packet)> bytes{};
    std::memcpy(bytes.data(), &original, sizeof(original));
    Packet restored{};
    std::memcpy(&restored, bytes.data(), sizeof(restored));
    assert(restored.kind == original.kind);
    assert(restored.price == original.price);
    assert(restored.quantity == original.quantity);
    // Compare members, never interpret padding or use memcmp as value equality.
}

void check_implicit_creation() {
    struct Pair { int bid; int ask; };
    void* storage = std::malloc(sizeof(Pair));
    if (storage == nullptr) {
        throw std::bad_alloc{};
    }
    // C++20 malloc may implicitly create this implicit-lifetime Pair and its ints.
    // No user-defined constructor is being bypassed, and every field is assigned.
    auto* pair = static_cast<Pair*>(storage);
    pair->bid = 100;
    pair->ask = 101;
    assert(pair->ask - pair->bid == 1);
    std::free(storage);
}

void check_explicit_lifetimes() {
    {
        OneSlot slot;
        assert(slot.get() == nullptr && Tracked::live == 0);
        auto* first = slot.emplace(11);
        assert(first->value == 11 && Tracked::live == 1);

        bool rejected = false;
        try {
            slot.emplace(12);
        } catch (const std::logic_error&) {
            rejected = true;
        }
        assert(rejected && slot.get() == first && first->value == 11);
        assert(Tracked::attempts == 1);

        slot.reset();
        slot.reset(); // Empty reset must not destroy twice.
        assert(slot.get() == nullptr && Tracked::live == 0);
        // Do not access *first in this interval: no live Tracked occupies the slot.
        auto* second = slot.emplace(22);
        assert(second->value == 22);
        // Same non-const complete type, exactly overlapping storage: transparent replacement.
        assert(first == second && first->value == 22);
        slot.reset();

        bool failed = false;
        try {
            slot.emplace(33, true);
        } catch (const std::runtime_error&) {
            failed = true;
        }
        assert(failed && slot.get() == nullptr && Tracked::live == 0);
        assert(Tracked::constructed == 2 && Tracked::destroyed == 2);
        auto* final = slot.emplace(44);
        assert(final->value == 44 && Tracked::live == 1);
    } // OneSlot destroys the final Tracked; the byte array itself does not do so.
    assert(Tracked::attempts == 4);
    assert(Tracked::constructed == 3 && Tracked::destroyed == 3 && Tracked::live == 0);
    std::cout << "attempts=" << Tracked::attempts << " constructed=" << Tracked::constructed
              << " destroyed=" << Tracked::destroyed << " live=" << Tracked::live << '\n';
}

int main() {
    check_layout_and_bytes();
    check_implicit_creation();
    check_explicit_lifetimes();
    std::cout << "layout, representation and lifetime checks passed\n";
}
~~~~

### 面试问答

#### 存储已经分配，为什么仍可能没有一个可访问的 T 对象？

存储提供空间和地址；对象还要满足类型的对齐、大小与生命周期开始条件。一般需完成相应初始化，C++20 另有指定操作隐式创建对象的规则。仅拿到地址或把它转换成 T*，不能保证任意 T 已经构造完成。

#### 在 std::byte 数组中放置 T，为什么 sizeof(T) 还不够？

缓冲区大小足够不代表起始地址满足 alignof(T)。可用 alignas(T) std::byte storage[sizeof(T)] 为单对象同时保证大小和对齐，随后显式构造 T。对齐本身不会调用构造函数，也不会保证成员具有可读取的值。

#### sizeof(T) 为什么可能大于各个数据成员 sizeof 的和？

成员间可能为对齐插入填充，末尾也可能有填充，使数组中下一个元素满足对齐要求。sizeof 表示完整对象占用的字节数，包含这些空间。具体数值依赖实现和 ABI，不能从一次本机输出推导所有平台的布局。

#### standard-layout 与 trivially copyable 分别约束什么？

standard-layout 约束成员、继承及访问控制等布局关系，为 offsetof 等操作提供条件；trivially copyable 关注特殊成员性质，并支持规范范围内的对象表示复制。两者不互相等价，都不保证无填充、固定字节序或可直接作为网络报文。

#### reinterpret_cast<T*>(buffer) 会运行 T 的构造函数吗？

不会。转换可以形成指针值，但不会执行 T 的构造或完成任意类型的生命周期管理。后续解引用还要检查实际对象是否存在、对齐与访问类型是否合法。demo 的转换只定位存储，真正创建 Tracked 的操作是 construct_at。

#### destroy_at 与释放对象所用存储有什么区别？

destroy_at 对现有对象执行销毁，不负责归还存储。显式销毁后，原地址通常仍属于已分配空间，但不能继续按活对象访问它。单槽缓冲区可在该处重新构造；动态分配的存储仍须按对应分配接口释放，不能对内嵌字节数组中的对象直接 delete。

#### 单槽中 construct_at 抛异常后，状态标志和析构应怎样处理？

只在构造成功返回后把槽位置为占用。构造失败时完整对象未构造成功，不应对它调用 destroy_at；已完成构造的基类和成员会按异常展开规则清理。槽位应保留为空，允许下一次尝试，不能提前发布对象指针。

#### 同一地址重新构造对象后，原指针什么时候可以自动指向新对象？

要满足透明替换条件，例如本例中同类型非 const 完整对象精确覆盖同一存储，并且新对象生命周期已经开始。基类、no_unique_address 成员等潜在重叠子对象不能直接套用这个简化情形。两次构造之间没有活对象时，旧指针不能用于读取成员。

#### std::launder 能否修复没有构造对象的原始缓冲区？

不能。它要求该地址已经存在生命周期内、类型相似的目标对象，并要求返回指针可达的字节原本就能由输入指针到达。它只在满足条件时取得指向该对象的指针，不分配、不构造，也不修复越界或不足的对齐。

#### C++20 允许 malloc 隐式创建某些对象，为什么不能借此跳过 string 的构造？

隐式创建只适用于规范指定的操作及 implicit-lifetime 类型，且不会启动其中非 implicit-lifetime 子对象的生命周期。malloc 不会调用 string 构造函数。即使外层聚合类型能隐式创建，其 string 成员也不能因此直接访问，仍要完成相应构造。

#### 对 trivially copyable 类型使用 memcpy，需要避免哪些推论？

规范支持在适用的完整对象间复制对象表示，以及把表示保存到字节数组后恢复。它不保证任意外部字节都是 T 的有效表示，也不负责复制指针指向的资源。填充字节使 memcmp 不能普遍代替成员值比较，字节序和布局还限制跨平台传输。

#### offsetof 能测出成员偏移，为什么仍不能证明类型有稳定的跨平台 ABI？

offsetof 对标准布局类型提供可移植的使用范围，所得偏移仍是当前实现的布局结果。对非标准布局类的支持是有条件支持，位域也不能这样查询。编译器、目标 ABI、对齐选项和成员变更都可能影响布局，需要单独约定并验证二进制边界。

#### 行情解析器能否直接把接收缓冲区转换成报文 struct 指针？

必须先证明足够长度、对齐、对象生命周期、访问类型、字段编码与本机表示一致；standard-layout 或相同 sizeof 单独都不够。通用解析更适合按协议字段解码到已构造对象。若要求零复制，应使用有边界的字节视图并明确接收缓冲区的复用时点，不能让下游保存已归还的借用。

#### 对象池复用了相同地址，怎样避免旧订单句柄误指向新订单？

同地址的新对象即使满足语言层面的透明替换，也不代表仍是同一业务订单。可用槽位索引加代际编号，在访问前验证槽位是否占用且代际匹配，并处理编号回绕。多线程时验证与使用之间还要有生命周期保护，单次检查无法阻止随后被回收。

#### 什么时候值得自己管理字节槽位，什么时候更适合 optional<T>？

普通可空对象优先用 optional<T> 表达是否已构造，减少手写状态和析构分支。固定布局或特殊存储来源可能需要自管槽位，但必须承担对齐、构造失败、重复销毁、复制移动和借用有效期的证明。先测确有收益，再选择更复杂的所有权实现。

#### 调整字段顺序或强制紧凑布局，是否一定能降低延迟？

字段重排可能减少填充，也可能影响接口 ABI；强制紧凑布局通常依赖扩展，并可能带来未对齐访问问题。真实收益取决于访问哪些字段、数组密度和跨线程写入分布。应固定业务负载测缓存行为、吞吐和尾延迟，不能只以 sizeof 更小作为结论。

#### 对象池有原子占用标志，就能在另一线程随时销毁对象吗？

不能。标志同步只解决约定中的可见性，仍须证明所有读者在销毁前结束访问，且复用后不会通过旧借用读取新一代对象。可用锁覆盖借用期间、传递独占所有权或采用受验证的回收协议；长期借用还会影响池容量和背压。

#### 一个手写对象池通过 ASan/UBSan 后，还需要什么验收证据？

还需逐条检查创建、访问、销毁和复用条件，验证异常退出、边界容量、重复操作与借用释放。Sanitizer 不保证发现同一分配内部的全部生命周期违规。应使用状态与资源计数断言，必要时加入代际检查，并在目标编译器和 ABI 下核对布局，不以无报告代替规则证明。

## ODR 与链接：从头文件定义到静态库提取

### 专题说明

#### 30 秒面试回答

ODR 约束同一实体可以在哪里定义、不同翻译单元的定义必须怎样一致。普通外部非 inline 函数或变量在弃置语句之外被 odr-use 时，需要程序中有唯一的定义；类、inline 实体和部分模板实体允许在不同翻译单元定义，但要满足相同 token 与名字查找等条件。头文件保护只能防止同一次预处理重复包含。链接器能发现一些重复或缺失符号，却不能完整检查 ODR，链接成功仍可能对应 IFNDR 程序。

#### 核心概念

本文采用 C++20 的传统源文件与文本头文件模型，示例默认可独立编译。多翻译单元、符号和静态库实验使用 Linux 上 GCC 13.3 与 GNU Binutils 2.42；命令与符号字母属于该工具链。命名模块、动态库装载和跨动态库符号可见性需要额外规则，不在此例范围内。

声明与定义 的关系决定了头文件应该放什么。函数原型 `int price();` 可以只声明，函数体通常构成定义。普通命名空间作用域的 `extern int limit;` 只声明；`int limit;` 和 `extern int limit = 7;` 都是定义。`extern` 不是一个无条件取消定义的开关。

翻译单元 包含源文件及其包含的文件内容，并排除条件编译跳过的行。把同一个头文件分别包含到 `a.cpp` 与 `b.cpp`，会让其内容分别出现在两个翻译单元。include guard 的宏状态属于各次预处理，不能在整个程序范围内只保留一次定义。

链接属性描述名字能否跨作用域或翻译单元指向同一实体。普通命名空间函数及许多变量名字具有外部链接；命名空间作用域的 `static` 和匿名命名空间可提供内部链接。函数局部变量一般没有链接，局部 `static` 仍可有静态存储期。判断链接属性与判断生命周期是两件事，规则见 basic.link。

#### 原理深入

##### 一个头文件可以让哪些定义出现多次？

普通非 inline 外部函数或变量常用“头文件声明、一个源文件定义”的组织方式。命名空间的变量声明只写 `extern` 且不带初始化，函数声明只给签名。调用者编译时有声明即可；定义所在对象必须进入最终链接。

类定义、inline 函数或变量，以及部分模板实体，允许在多个翻译单元中定义。N4861 basic.def.odr 为这类多定义列出条件，包括定义出现在不同翻译单元、未附属于命名模块、相同 token 序列，以及对应名字查找等要求。这里不能简化成“函数体长得一样就行”。模板还涉及实例化点等约束，显式特化也不能一律当成普通模板定义处理。

例如一个 inline 函数体在两个翻译单元都是 `return limit;`，若它分别读到不同的可变内部链接对象，就不能仅凭相同文本判定合法。标准对某些未被 odr-use 的内部常量等情况有有限例外；它们不允许把任意 per-TU 可变状态藏进外部 inline 定义。

头文件中的命名空间 `static` 变量则是另一种情况：每个翻译单元得到自己的实体，可以合法存在，却可能不符合“所有组件共享一个计数”的需求。普通非模块、非模板情形下，未被先前声明改变链接的非 volatile 命名空间 `const` 变量也默认内部链接；`inline`、`extern` 等是该规则的例外。因而单独 `constexpr` 的命名空间变量通常仍是内部链接，`inline constexpr` 则适合表达共享常量实体，前提是没有另加 `static` 等改变链接。

##### ODR-use 决定何时需要实体定义

demo 的 `declared_only` 只有 `extern int` 声明，却用于 `sizeof`。该操作数不求值，计算大小只需要已知类型，不需要这个对象的定义。相反，demo 取得 `external_value` 的地址并递增它，这些操作需要定义。

ODR-use 的完整规则涉及潜在求值、常量表达式、左值到右值转换等条件，不能写成“使用名字就是 odr-use”或“只有取地址才是 odr-use”。函数被潜在求值的表达式命名时通常也会被 odr-use。优化器删除一次运行时工作，不会自动取消源程序必须满足的定义要求。

##### 外部 inline 仍有统一的实体身份

按照 dcl.inline，符合条件的外部链接 inline 函数或变量跨翻译单元是同一实体，具有同一地址；这种 inline 函数体内的局部 static 也指向同一对象。inline 定义需要在相应使用它的定义域中可达，在本文构建模型中通常通过头文件提供。

demo 比较 A、B 返回的三个地址：外部非 inline 变量、外部 inline 变量、外部 inline 函数中的局部 static。三组都相等。命名空间 `static internal_value` 的地址则不同，分别递增后各为 1。`inline` 不改变函数的链接属性，若函数本身是 `static inline`，应按各翻译单元各自的函数实体分析。

##### 诊断要求与链接结果分别判断

同一翻译单元中重复定义同一变量会违反需要诊断的规则，demo 用 `ODR_BAD_SAME_TU` 检查编译器报告重定义。intro.compliance 要求符合条件的实现至少给出一条诊断，并不要求所有诊断都表现为拒绝生成文件。普通跨翻译单元的非 inline 外部定义冲突、odr-use 后缺少所需定义，以及不满足条件的外部 inline 多定义，不能统称为“标准要求链接器报错”。相关情形可能是 ill-formed, no diagnostic required，简称 IFNDR。

GNU ld 在本例能报告前两种跨翻译单元问题。若两个 inline 定义因构建宏不同而产生不同 token，链接器仍可能选择或合并符号，让链接完成。这样的程序没有因此变得合法；本章不运行故意制造的 IFNDR 产物，也不把某次观察到的函数体当作语言保证。

#### 数据结构/系统内部实现

在本实验中，GCC 驱动预处理、编译、汇编及链接步骤。`-E` 停在预处理，`-S` 停在汇编文本，`-c` 产生对象而不链接，见 GCC Overall Options。因此一个 cpp 编译成功只说明当前翻译单元走到了对象文件阶段，其他对象中的定义是否存在尚未确定。

对象文件携带符号及相应代码、数据或重定位信息。使用 `nm -C` 可以反修饰 C++ 名字，帮助查看哪个对象引用符号、哪个对象提供定义。GNU nm 的常见标记及本例观察如下：

| 标记 | 本例中的符号                         | 读取方式                                |
| ---- | ------------------------------------ | --------------------------------------- |
| `D`  | A 中的 `external_value`              | 已初始化数据区中的定义                  |
| `U`  | B 中的 `external_value`              | 本对象没有定义，需要链接解析            |
| `T`  | `view_a`、`touch_b` 等               | 代码区中的定义                          |
| `b`  | 各对象的 `internal_value`            | 局部的零初始化存储符号                  |
| `W`  | `function_counter` 等                | 此 GNU 实现发出的弱符号                 |
| `u`  | `shared_visits`、局部 static `count` | GNU unique 符号，不是普通的局部符号标记 |

这些字母不属于 ISO C++ 对符号编码的规定，也不能用“所有小写都内部链接”概括。工具链和优化选项改变后，符号可能不同或不再独立出现。不同对象文件中相同的节内偏移不表示运行时地址相同；本例通过正常程序中的指针比较验证实体身份。

静态库是对象等文件的归档。`ar rcs` 收集成员并建立符号索引，见 GNU ar。归档创建成功不表示成员的外部引用已解析，也不表示把所有成员放入同一个程序一定合法。

在 GNU ld 的普通归档搜索 中，链接器在命令行遇到库时，按此前尚未解决的引用提取需要的成员；同一归档内部会利用成员间的引用，但后面才出现的普通对象不会自动使已经处理的库重新搜索。因此本例把 `MAIN.o` 放在 `libodr-parts.a` 前。库之间存在循环引用时，可以调整组件依赖、重复列库，或采用 GNU 的 `--start-group` / `--end-group` 重复搜索；组搜索有额外链接成本。GCC 的 Link Options 也说明了库顺序对解析的影响。

#### C++ runnable demo

单个源文件保留默认独立运行方式。多翻译单元模式用 `ODR_TU_A`、`ODR_TU_B`、`ODR_TU_MAIN` 分别选择一个实现区域，相当于把公共声明区放进头文件、把三段实现放进三个 cpp。公共 inline 定义保持相同，且不读取 per-TU 的 `internal_value`；只有各自唯一的 `view_a/view_b` 与 `touch_a/touch_b` 访问本翻译单元的内部对象。

```cpp include=examples/odr-linkage.cpp

```

默认模式只使用标准 C++20，可在支持它的工具链运行。保持断言启用，不要定义 `NDEBUG`：

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/odr-linkage.cpp -o /tmp/odr-single
/tmp/odr-single
```

预期输出 `single-TU: entity identity and bounded updates OK`。此时 A、B 函数在同一个翻译单元，`internal_value` 也只有一个，最终值为 2。

以下 Bash 命令从仓库根目录执行，使用 GCC 与 GNU Binutils。保留同一个 shell 中的变量，以便继续执行后面的诊断实验：

```bash
set -eu
src="$PWD/examples/odr-linkage.cpp"
work="$(mktemp -d /tmp/odr-linkage.XXXXXX)"
flags=(-std=c++20 -O0 -g -Wall -Wextra -Wpedantic -Werror)
for unit in A B MAIN; do
  g++ "${flags[@]}" -DODR_MULTI_TU -DODR_TU_$unit -c "$src" -o "$work/$unit.o"
done
g++ "$work/MAIN.o" "$work/A.o" "$work/B.o" -o "$work/multi"
"$work/multi"
ar rcs "$work/libodr-parts.a" "$work/A.o" "$work/B.o"
g++ "$work/MAIN.o" "$work/libodr-parts.a" -o "$work/archive"
"$work/archive"
nm -C "$work/A.o" "$work/B.o"
```

直接对象链接和静态库链接都应输出 `multi-TU: shared entities and separate internal state OK`。断言同时验证共享对象地址、内部对象地址、共享计数总和与分离计数；多翻译单元模式并不依赖打印地址再人工猜测。`declared_only` 没有定义且未被 odr-use，本次 GNU 对象符号输出也没有它。

错误变体只用于检查构建诊断。下面的帮助函数要求命令失败，并打印日志；阅读日志时核对表中原因，不能把任意失败都当作成功验证：

```bash
expect_failure() {
  name="$1"
  shift
  if "$@" >"$work/$name.log" 2>&1; then
    echo "unexpected success: $name" >&2
    exit 1
  fi
  cat "$work/$name.log"
}
expect_failure same-tu g++ "${flags[@]}" -DODR_BAD_SAME_TU -c "$src" -o "$work/same-tu.o"
g++ "${flags[@]}" -DODR_MULTI_TU -DODR_TU_B -DODR_BAD_DUPLICATE -c "$src" -o "$work/duplicate-B.o"
expect_failure duplicate g++ "$work/MAIN.o" "$work/A.o" "$work/duplicate-B.o" -o "$work/duplicate"
g++ "${flags[@]}" -DODR_MULTI_TU -DODR_TU_A -DODR_BAD_MISSING -c "$src" -o "$work/missing-A.o"
expect_failure missing g++ "$work/MAIN.o" "$work/missing-A.o" "$work/B.o" -o "$work/missing"
expect_failure order g++ "$work/libodr-parts.a" "$work/MAIN.o" -o "$work/wrong-order"
```

| 变体        | 本次工具链观察                                               | 检查的边界                           |
| ----------- | ------------------------------------------------------------ | ------------------------------------ |
| `same-tu`   | 编译时报 `external_value` redefinition                       | 同一翻译单元重复定义，需要诊断       |
| `duplicate` | 链接时报 `external_value` multiple definition                | 跨 TU 冲突，本次 GNU ld 检出         |
| `missing`   | 链接时报 `external_value` undefined reference                | odr-use 后缺少定义，本次 GNU ld 检出 |
| `order`     | 链接时报 `view_a/view_b/touch_a/touch_b` undefined reference | 库先于引用对象，成员未按预期提取     |

错误变体没有运行步骤。最后一项演示链接输入顺序，不应归因于源文件里的两个正常定义区域违反 ODR。对正常程序还可启用 ASan/UBSan；它们检查实际执行中的相应错误，不会替代跨翻译单元 ODR 审查。该 demo 为有界单线程程序，没有动态库、模块、并发初始化竞争或性能基准。

#### 高频追问

##### 给头文件中的函数加 inline 就一定合法吗？

还要检查函数在各翻译单元的定义与名字查找是否满足 ODR，以及每个需要定义的地方能否看到它。比如调试宏改变函数体、包含顺序改变可见重载、生成配置改变公共类型，都可能破坏条件。用 `-E` 比较预处理输出有助于发现 token 差异，但相同 token 仍需检查名字查找。

##### 把变量改成 static 能消除重复定义问题吗？

它可以让各翻译单元各有一个内部实体，从而改变了对象的共享语义。若原需求是统一风险阈值或累计计数，分离状态会造成业务错误。应该先决定所有权，再选择外部声明加单一定义，或符合条件的外部 inline 定义；线程安全需要额外设计。

##### 为什么静态库里有函数，仍然 undefined reference？

“库里有”还要匹配实际需要的完整符号。参数类型、命名空间或条件编译不同，可能得到另一个符号；内部链接定义也不能作为跨 TU 的对应定义。确认名字后，再检查实际链接输入、归档成员索引与库顺序。可用 GCC `-v` 查看驱动执行的命令，用 `nm -C` 对比提供方和引用方。

##### whole-archive 可以作为修复开关吗？

GNU `--whole-archive` 会要求包含指定归档中的全部成员，适合一些需要显式保留成员的构建安排。它可能增加体积，也可能让原来未提取成员中的重复定义暴露出来。该选项不会让不满足 ODR 的定义变得合法；静态注册优先考虑清楚的注册入口和生命周期。

#### 容易答错的点

- 把 `int x;` 当成 C++ 的纯声明。命名空间作用域下它已是定义；纯外部声明通常写 `extern int x;`。
- 认为头文件有 include guard 就不会跨 cpp 重复定义。不同翻译单元有各自的预处理过程。
- 把 inline 理解成编译器必须展开调用。关键字有语言层定义与身份规则，实际展开由实现决定。
- 认为每个 TU 的外部 inline 变量各有一份。满足 ODR 时它们是同一实体；内部链接对象才需要按各 TU 分开分析。
- 认为 `U` 表示程序已经缺少定义。它只描述当前对象，定义可以来自其他链接输入。
- 把弱符号合并当成 ODR 正确性的证明。符号解析不核对所有定义的 token、类型与名字查找。
- 把链接成功的 IFNDR 程序归类为“标准允许任取一个结果”。程序已不符合语言要求，不能从某次运行挑选可依赖行为。
- 给链接器允许重复定义的选项后就宣布修复。工具选项改变解析方式，源程序的语言义务仍然存在。

#### 性能分析

ODR 本身没有可报告的运行时 O(1) 或 O(n) 操作；它是程序合法性约束。符号搜索、归档扫描及优化的成本属于具体工具链，受对象数、符号数、依赖结构与构建参数影响。GNU 库组重复搜索可能增加链接时间，不能只为掩盖依赖混乱而无条件把所有库放进组中。

将定义移入公共头文件会扩大修改后的重编范围。即使最终程序只保留一种实体表示，各翻译单元仍要处理相关源代码。评估时分别记录干净构建、无改动构建、修改公共头文件后的增量构建耗时，并核对实际重编对象；不能把一次缓存命中与另一次完整编译直接比较。

运行时实验应先检查最终代码是否真的发生调用展开或其他优化，再测完整调用路径的吞吐与 p50/p99/p99.9。最终可执行文件的代码体积、指令缓存压力和编译时间都可能改变；目标文件里出现多个弱定义不直接等于最终有多份运行时代码。保持输入、编译器版本和优化选项可比，并多次重复测量。本文没有性能实测，demo 的断言只验证实体身份和有限更新。

#### Quant/Low-Latency 场景

行情解析、风控和发单路径经常共用头文件中的配置与结构定义。若不同目标使用不同宏，让同一订单结构的字段或 inline 校验逻辑发生变化，即使最终符号能解析，也可能已经违反 ODR。构建系统应让影响公共定义的配置成为明确依赖，生成头文件更新后重编全部受影响对象，发布前用同一套接口与回放检查产物。

头文件里的 `static` 计数可能让接收端与下单端各自记录“累计拒单数”。这种分离可能符合 C++ 规则，却让监控或限额判断拿到不完整状态。先确定计数属于某个线程、组件还是整个进程，再设计访问入口；若改为共享 inline 变量，多线程递增仍需同步。此 demo 的两个调用顺序执行，不能作为并发共享计数方案。

策略或协议处理器若靠静态库成员中的注册对象自动登记，成员未被提取就可能没有注册效果。构建时检查最终成员与符号，运行时验证应有的处理器集合；对于订单路径，缺失处理器要进入明确失败流程，不能静默回退成一个看似成功的空处理。显式注册入口通常更容易安排启动顺序和错误报告。

#### 相关专题

- RAII 与异常安全：实体的链接身份确定后，继续检查对象初始化、销毁和失败路径。
- ABI 与名字改编：继续排查符号身份、调用边界和二进制兼容，链接成功也不能替代接口一致性检查。
- 模板与 concepts：补充模板定义可见性、实例化与约束规则，不能只套用普通函数的组织方式。
- C++ 内存模型：多个线程访问同一共享实体时，继续分析数据竞争和 happens-before。
- shared_mutex：对共享配置安排同步与结果生命周期，inline 变量本身不提供锁保护。

#### 分层面试题

L1 从一段声明能否成为定义、定义进入哪些翻译单元开始；L2 结合对象地址与符号表解释各实体的关系；L3 检查配置、增量构建和静态库边界。回答构建失败时，说明错误发生在编译还是链接，并指出当前证据能证明什么：发现一个具体错误与证明整个程序满足 ODR，需要不同程度的检查。

### 配套代码示例

文件：`odr-linkage.cpp`

~~~~cpp
#include <cassert>
#include <iostream>

#if defined(ODR_MULTI_TU)
#if (defined(ODR_TU_A) + defined(ODR_TU_B) + defined(ODR_TU_MAIN)) != 1
#error "Select exactly one of ODR_TU_A, ODR_TU_B, ODR_TU_MAIN"
#endif
#endif

// Header-like region: the definitions here have identical tokens in every TU.
namespace odr_demo {
extern int external_value;
extern int declared_only;  // No definition: the sizeof below does not odr-use it.
static_assert(sizeof(declared_only) == sizeof(int));

inline int shared_visits = 0;

inline int& function_counter() {
    static int count = 0;
    return count;
}

inline void touch_shared() {
    ++shared_visits;
    ++function_counter();
}

[[maybe_unused]] static int internal_value = 0;

struct View {
    int* external;
    int* shared;
    int* function_local;
    int* internal;
};

View view_a();
View view_b();
void touch_a();
void touch_b();
}  // namespace odr_demo

#if !defined(ODR_MULTI_TU) || defined(ODR_TU_A)
namespace odr_demo {
#ifndef ODR_BAD_MISSING
int external_value = 7;
#endif

#ifdef ODR_BAD_SAME_TU
int external_value = 11;  // Intentional compile failure; never run this variant.
#endif

View view_a() {
    return {&external_value, &shared_visits, &function_counter(), &internal_value};
}

void touch_a() {
    ++external_value;
    ++internal_value;
    touch_shared();
}
}  // namespace odr_demo
#endif

#if !defined(ODR_MULTI_TU) || defined(ODR_TU_B)
namespace odr_demo {
#ifdef ODR_BAD_DUPLICATE
int external_value = 11;  // Cross-TU violation: expected GNU linker failure.
#endif

View view_b() {
    return {&external_value, &shared_visits, &function_counter(), &internal_value};
}

void touch_b() {
    ++external_value;
    ++internal_value;
    touch_shared();
}
}  // namespace odr_demo
#endif

#if !defined(ODR_MULTI_TU) || defined(ODR_TU_MAIN)
int main() {
    using namespace odr_demo;
    const View a = view_a();
    const View b = view_b();
    assert(a.external == b.external && *a.external == 7);
    assert(a.shared == b.shared && *a.shared == 0);
    assert(a.function_local == b.function_local && *a.function_local == 0);
#ifdef ODR_MULTI_TU
    assert(a.internal != b.internal);
#else
    assert(a.internal == b.internal);
#endif
    touch_a();
    touch_b();
    assert(*a.external == 9);
    assert(*a.shared == 2);
    assert(*a.function_local == 2);
#ifdef ODR_MULTI_TU
    assert(*a.internal == 1 && *b.internal == 1);
    std::cout << "multi-TU: shared entities and separate internal state OK\n";
#else
    assert(*a.internal == 2 && *b.internal == 2);
    std::cout << "single-TU: entity identity and bounded updates OK\n";
#endif
}
#endif
~~~~

### 面试问答

#### extern int x、int x 和带初始化的 extern 分别是否定义变量？

在普通命名空间作用域，extern int x; 只声明，int x; 已经是定义，extern int x = 7; 也因带初始化成为定义。不能把 C 的暂定定义习惯直接搬到 C++；头文件里的非 inline 外部变量定义会在每个包含它的翻译单元出现。

#### 翻译单元与一个 cpp 文件是否完全相同？

传统文本包含模型中，翻译单元由源文件及包含的头文件内容组成，并排除条件编译跳过的行。两个 cpp 包含同一个头文件，会各自得到其中的声明与定义；头文件通常不作为独立翻译单元参与这次普通构建。

#### 命名空间作用域 static 变量的链接属性有什么影响？

其名字具有内部链接，不同翻译单元中同名的此类变量是各自的实体。把它定义在头文件中会形成每个翻译单元一份状态。链接属性决定名字能否跨翻译单元指向同一实体，不能与对象保存多久的存储期混为一谈。

#### include guard 为什么不能解决跨翻译单元重复定义？

它阻止头文件在一次预处理过程中被重复展开。每个 cpp 有自己的预处理过程，仍可各自包含该定义。外部非 inline 实体通常应在头文件声明、在一个源文件定义；适合多定义的实体则需要满足对应 ODR 条件。

#### inline 是否保证调用处展开，或者每个 cpp 各有一份对象？

inline 不保证机器码在调用处展开。在满足 ODR 的普通外部链接情形下，inline 函数或变量是一个实体，跨翻译单元地址相同。若另外使用 static 使名字具有内部链接，则需要按各翻译单元自己的实体理解。

#### 只声明 extern int x 后使用 sizeof(x)，一定需要 x 的定义吗？

这里 sizeof 的操作数不求值，不会 odr-use 这个 int 对象，因此仅这一用途不要求提供定义。取地址或普通运行时读取通常需要定义；ODR-use 还包含常量表达式等例外，不能只按源代码里有没有写出变量名判断。

#### 不同翻译单元里的 inline 函数定义文本相同就够了吗？

还不够。普通非模块情形下，多定义需满足相同 token 序列及对应名字查找等 ODR 条件。同一段函数体若在不同翻译单元查找到不同对象或重载，仍可能违规；标准列出的某些内部常量例外也不能推广到可变状态。

#### 外部 inline 函数中的局部 static 在多个翻译单元共享吗？

当这些定义满足 ODR 且函数具有外部链接时，函数体中的局部 static 是同一个对象。demo 从 A、B 返回它的地址并比较，再分别递增得到总数 2。函数若具有内部链接，则每个函数实体可以拥有自己的局部 static。

#### 命名空间 const 与 inline constexpr 变量默认有何链接差异？

在本文普通非模块、非模板且无先前声明改变链接的情形，非 volatile 的命名空间 const 变量默认内部链接，单独 constexpr 变量也通常如此。加入 inline 后不再因这条 const 规则获得内部链接，可用 inline constexpr 定义共享实体；仍需检查是否另有 static。

#### 重复定义和缺少定义是否都要求编译器或链接器报错？

同一翻译单元内重复定义违反需要诊断的规则。本文普通跨翻译单元的外部非 inline 重复定义，以及 odr-use 后缺少定义，则不能一概宣称标准要求诊断。GNU ld 在示例中报告 multiple definition 和 undefined reference，这是本工具链的观察。

#### nm 看到 U 或 W 后，能直接判断程序是否违反 ODR 吗？

U 表示这个目标文件有未定义符号，其他链接输入仍可能提供它；W 是 GNU nm 的弱符号标记，可出现在 inline 实现中。符号表帮助定位提供方和引用方，却不验证各翻译单元里的 token、类型和名字查找一致性，不能据此证明 ODR 合法。

#### 为什么 MAIN.o libparts.a 能链接，反向顺序却可能失败？

在本文 GNU ld 的普通静态库搜索中，链接器到达库的位置时，为此前未解决的引用提取成员。库出现在 MAIN.o 前面时，还没有这些引用，后面的对象也不会自动让该库重扫。应按引用关系放置库，循环依赖则需要重整边界或使用工具链的库组机制。

#### 头文件中的宏让两个 TU 看到不同 inline 函数体，链接成功能发布吗？

不能以链接成功作为放行证据。不同 token 序列会破坏相关多定义条件，普通跨翻译单元场景可属于 IFNDR。应统一影响公共定义的构建配置，比较预处理输出并重建依赖对象；测试某次选中了哪个函数体不能修复语言层问题。

#### 行情接收与下单组件读取到不同的头文件 static 风控计数，该如何定位？

先确认两个访问是否来自不同翻译单元，以及计数是否具有内部链接。若每个 TU 各有对象，这可能完全符合语言规则却不符合业务要求。通过对象地址和符号定位实体，再选择集中所有者或明确共享定义；共享后还要单独设计并发同步，inline 本身不提供同步。

#### 只重编部分源文件后开始出现异常，怎样检查公共类型定义不一致？

比较出问题对象各自的编译选项、宏和预处理后的公共类型定义，检查构建依赖是否漏掉头文件或生成配置。旧对象可能保留旧布局，新对象已使用新布局，符号名相同也不能保证 ODR 合法。修复依赖后全量重建受影响产物，再执行相关接口与回放测试。

#### 静态库里的注册对象构造函数没有执行，应先检查什么？

先确认包含注册对象的归档成员是否被提取进最终程序。普通按需提取不会仅因成员含有初始化副作用就必然选中它。可设置明确的注册入口或引用锚点；使用 whole-archive 时要限定范围并检查体积、重复符号和初始化依赖，它不是通用 ODR 修复开关。

#### 收到 undefined reference 后，应怎样缩小问题范围？

先核对完整符号及其反修饰结果，再用 nm 找引用对象与定义所在对象，检查签名、命名空间、条件编译和是否误设内部链接。若定义在静态库，继续查成员是否入库、库顺序与提取过程。最后核对实际链接命令，避免只看 IDE 中显示的源码是否存在。

#### 为降低调用开销把函数移进头文件后，应怎样评估收益和成本？

保持算法、输入和优化选项可比，检查生成代码是否真的改变，再测完整路径吞吐和尾延迟。同时记录最终可执行文件代码体积、编译和链接时间；头文件改动还会扩大重编范围。inline 关键字不保证展开，单看目标文件出现几份弱符号也不能推断最终运行成本。

## RAII 与异常安全：从资源释放到提交边界

### 专题说明

#### 30 秒面试回答

RAII 把释放责任放进拥有者对象的析构函数，正常退出和异常栈展开都能按生命周期清理资源。它能帮助防止泄漏，但业务状态是否回到原值还要看操作的异常保证：基本保证保留不变量，强保证要求失败后状态不变。常见做法是先在临时副本上完成可失败的工作，再用不抛出的操作提交。`noexcept` 限制异常越过函数边界，违约会触发 `std::terminate`，不会自动完成回滚。

#### 核心概念

资源可以是动态内存、文件句柄、锁或容量配额。拥有者负责释放，借用者只在约定的生命周期内访问。自动存储期的 `unique_ptr` 可以拥有堆上对象，类成员也能拥有资源；RAII 不要求资源本身位于栈上。获取资源后，应立即建立拥有关系，避免在裸资源与包装对象之间插入可抛出的操作。Core Guidelines E.6 给出了这一资源管理约定。

异常保证描述一次操作失败后的状态，需先明确它覆盖的对象和可观察效果。

| 保证       | 异常发生后的契约                   | 本文例子                       |
| ---------- | ---------------------------------- | ------------------------------ |
| 基本保证   | 不变量成立，不泄漏资源，值可以改变 | 批量追加已完成的前缀可以保留   |
| 强保证     | 契约涵盖的可观察状态与调用前一致   | 临时副本失败，原账本不变       |
| 不抛出保证 | 操作不会向调用者传播异常           | 受条件约束的 `swap` 与资源清理 |

这些术语可参照 Abrahams 的异常安全说明。该资料用于术语和推理方法；其中早期标准库细节应以本文引用的 C++20 N4861 条文为准。

`noexcept` 是语言中的异常说明。一个返回错误码的函数可以不抛出，同时报告业务失败；声明了 `noexcept` 的函数也可能因为违约而终止进程。因此评审时要分别检查异常能否传播、失败如何报告、状态留下什么变化。

#### 原理深入

##### 构造完成了多少，就清理多少

demo 中 `Session` 先构造 `first_`，再构造 `second_`，最后执行构造函数体。第二次获取失败时，`first_` 已经负责第一个资源，异常展开会析构它；`second_` 尚未完成初始化。若在构造函数体抛出，两个成员都要清理，顺序为 `second_`、`first_`。

这个非委托构造函数未成功返回，所以不会调用 `Session::~Session()`。如果把释放工作全部放进完整对象的析构函数，再让成员只是裸资源句柄，就可能漏掉构造中途失败的路径。已完成成员自己的析构负责填补这条路径。N4861 的构造异常规则 还单列了委托构造的情况：目标构造已经完成后，委托构造函数体抛出时会调用完整对象的析构函数。

成员按类中声明的顺序初始化，修改初始化列表的书写顺序不会改变它。一个成员需要在另一个成员析构期间继续存在时，应把被依赖者声明在前，让它后析构。相关顺序由 class.base.init 规定。

##### 清理完成不代表状态恢复

设账本原来是 `[10]`，一次调用要追加 `[20, 30, 40]`。直接连续调用 `push_back`，在追加 `30` 之前失败，账本会留下 `[10, 20]`。内存没有泄漏，条目仍符合非负整数的不变量，但整个批量已经产生部分效果。

`append_strong` 将原账本复制到 `staged`，只修改这份副本。复制构造失败时，容器的构造清理路径负责已完成的部分；副本构造完成后，验证或追加失败会触发临时 vector 的析构。这些路径都没有写入原账本。全部完成后，`entries_.swap(staged)` 交换新旧存储。此时 `staged` 接管旧存储，离开函数时清理。证明分为两个阶段：提交前可以失败，但不动原状态；提交及其后的清理必须不抛出。

反过来，原地更新后再尝试回滚，需要证明撤销操作也能完成。若撤销仍依赖可能抛出的复制赋值，第二次失败会使“恢复旧值”的承诺落空。回滚日志可以减少整份复制，但必须在修改前准备好撤销信息，并保证应用撤销记录时不需要新的可失败操作。

##### 析构与异常边界

不带显式异常说明的析构函数，异常说明由相关基类和成员析构决定，通常为不抛出；不能简单概括成所有析构都无条件 `noexcept`。若异常逃出不抛出的析构函数，或者在已有异常的栈展开中又逃出一个析构异常，程序将调用 `std::terminate`。except.spec 与 except.terminate 分别规定了这两类条件。

析构函数内部可以捕获错误，但吞掉错误后仍要满足释放责任。需要调用者处理的写入、刷新或提交失败，应放进显式接口；析构只负责不抛出的兜底清理。失败后句柄是否仍然有效、能否再次关闭，要依据所包装的系统 API 约定。

#### 数据结构/系统内部实现

`unique_ptr` 可以按“空拥有者”和“拥有一个对象”理解。移动构造 后接收者负责释放，源拥有者为空；借用的裸指针不会因此取得释放权。默认删除器最终销毁并释放动态对象，自定义删除器则可以配对其他资源 API。C++20 对 unique_ptr 析构 要求删除器调用不抛出；把会抛出的清理动作塞进删除器不符合这个使用条件。具体对象大小与删除器存储方式属于实现细节。

账本示例只有一个 `vector<int>` 成员，不变量为“所有已存条目均非负”。`snapshot()` 返回值副本，避免调用者长期持有内部元素引用。它自身也可能因分配失败而抛出，但不会改变账本。若接口改为返回内部 `span`，则成功提交后旧引用会随着临时 vector 的销毁而悬空；失败时的强保证并未承诺成功时保留引用。

| 阶段        | `entries_` | `staged`         | 失败后的处理                     |
| ----------- | ---------- | ---------------- | -------------------------------- |
| 复制旧值    | 原状态     | 正在构造         | 原状态不变，已构造部分由容器清理 |
| 验证、追加  | 原状态     | 新状态的中间结果 | 临时 vector 析构                 |
| `swap` 提交 | 新状态     | 旧状态           | 本例满足不抛出条件               |
| 函数退出    | 新状态     | 销毁旧存储       | `int` 析构和默认分配器释放不抛出 |

本例使用默认分配器，`vector<int>::swap` 可作为不抛出的提交动作，并用 `static_assert` 检查异常说明。推广到有状态分配器时，需要同时核对交换的合法性：不传播分配器且两者不相等时，交换行为未定义，单看函数签名的 `noexcept` 不够。vector.capacity 和 容器分配器要求 给出了对应条件。

这是一段单线程本地状态更新算法。`swap` 不提供线程间原子可见性，资源自动释放也不会消除其他线程的悬空访问。

#### C++ runnable demo

程序用资源计数与释放轨迹检查构造失败清理，再比较基本保证与强保证。资源用普通动态对象模拟，未接入文件系统或网络。失败检查点按“已追加条目数”触发：`0` 表示首次追加前，批量长度表示全部准备完成但尚未返回或提交。

```cpp include=examples/raii-exception-safety.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/raii-exception-safety.cpp -o /tmp/raii-demo
/tmp/raii-demo
```

使用 C++20 标准库，无操作系统专用 API。不要定义 `NDEBUG`，示例依靠断言验证结果。预期输出为：

```text
RAII cleanup, ownership transfer, basic/strong guarantees: OK
```

验证内容包括第一资源获取失败、第二资源获取失败、构造函数体失败、正常析构顺序、移动后源拥有者为空、对空拥有者重复 `reset`，以及批量长度为 3 时的四个失败位置。基本保证版本核对保留的前缀并继续追加；强保证版本逐次与旧快照比较。空账本、空批量、成功提交和批量中途遇到负数也有断言。

注入点没有替换分配器，不能据此声称已经穷举 `bad_alloc`。要扩展到真实分配失败，可增加带计数器的测试分配器，再从第一次分配开始逐个失败；同时检查该分配器对 `swap` 的传播与相等性条件。当前资源计数器仅用于单线程小规模测试，不是可并发使用的资源监控器。

#### 高频追问

##### 所有成员都用了 RAII，类就一定满足基本保证吗？

如果类同时维护条目 vector 和条目总数，先递增总数再追加元素，追加失败时两个字段可能不一致。RAII 会回收临时资源，却不会推导并修复跨字段不变量。应调整更新顺序、合并状态，或用可靠的回滚恢复一致性。

##### 两个有强保证的操作顺序执行，组合操作也有强保证吗？

第二个操作只负责恢复到它开始前的状态，第一个成功操作的效果仍会保留。demo 的基本保证批量追加正好展示了这点。评审者应先圈定调用者要求原子完成的范围，再检查这个范围是否只有一次不会失败的提交。

##### 为什么移动构造的异常说明会影响 vector？

扩容时，如果移动已经改变若干旧元素，随后一个移动又抛出，容器未必能恢复旧值。对尾部单元素插入，C++20 在元素满足可复制插入或不抛移动等条件时给出无效果保证；不可复制元素的移动构造抛出时，相关条文允许效果未指定。这里应查具体操作的 vector.modifiers，不能把“vector 总会复制”或“用了移动就有强保证”当作通用结论。

#### 容易答错的点

- “构造抛出后总会调用本对象的析构。”非委托构造失败时，清理的是已经完成的成员和基类；委托构造有目标构造已完成后的例外。
- “加上 `noexcept` 就把失败处理好了。”越界异常会触发终止，函数不会因此获得回滚能力，也不保证分配成功。
- “基本保证就是不泄漏内存。”锁、句柄等资源也需要释放，跨字段不变量也必须保持。
- “`swap` 不会抛出，所以任何两个容器都可以交换。”还要满足分配器等前置条件。未定义行为不会因为 `noexcept` 而变得合法。
- “强保证保护调用前的所有引用。”它约束失败路径；成功替换存储可能使旧引用失效。
- “用了 RAII，进程终止前一定会释放资源。”`terminate` 等路径不具备通常的作用域退出保证；未捕获异常与越过不抛出边界时，终止前是否展开还存在实现定义的范围。

#### 性能分析

设旧账本有 `n` 条，批量有 `m` 条。强保证示例复制旧数据，再追加并清理旧存储，整体工作量为 O(n + m)，峰值额外存储也为 O(n + m)。`swap` 本身是常数复杂度，但只占调用中的一步。即使批量为空，当前代码也会复制旧账本；若业务把空更新定义为无操作，可以在复制前直接返回。

基本保证版本省去整份副本，批量尾部追加的摊还开销与 `m` 有关，但某次重新分配仍可能搬移已有的 `n` 个元素。它和强保证版本的失败契约不同，比较耗时时要先确认业务允许部分提交。回滚日志适合修改范围较小且撤销动作可靠的表示，所需日志容量、元素恢复成本及失败时的路径也要纳入测量。

没有实测数据时，只能描述上述操作和分配成本。若要评估热路径，固定编译器、优化参数、输入规模与失败频率，分别测正常更新和注入失败。记录吞吐、端到端 p50/p99/p99.9、分配次数和峰值内存；计时范围必须包含临时对象销毁。将日志输出放在计时区外，并检查旧状态是否恰好在最敏感的线程上释放。

异常实现的展开表、异常对象管理与生成代码依赖工具链，C++ 不规定固定纳秒成本。“没有抛出就完全没有性能影响”需要具体生成代码和测量支持，不能从 RAII 的语义推导。

#### Quant/Low-Latency 场景

风控参数更新可以先在未发布对象上解析、校验限额之间的约束，完成后再发布。这样失败时仍可使用旧版本。但多个读线程参与后，还要解决发布同步和旧版本回收。后台构造新对象、前台替换指针、后台释放旧对象是一种分工设想，真正实现时必须证明最后一个读者已经离开，不能在替换后立即删除旧对象。

订单网关的边界不同：发出的报文可能已经被对端接收，本地异常无法撤销该外部效果。设计需要区分“确定未发送”“发送结果未知”和“已确认”，保留可恢复的订单标识与状态，再根据具体协议的查询、回报和去重能力处理。把异常统一映射成“下单失败”后直接重发，会掩盖结果未知的情况。

行情处理线程的缓冲区和锁适合交给 RAII 管理，但析构位置也影响延迟。如果一次退出会批量归还大量缓冲区，清理成本可能集中在该线程上。延迟回收可以改变成本落点，同时需要有界队列、背压和所有权转移约定；队列满时的处理不能静默丢弃唯一拥有者。

#### 相关专题

- move 与值类别：继续分析所有权转移、移动后状态，以及移动操作的异常说明。
- vector 扩容与迭代器失效：把异常保证与成功更新后的借用失效规则一起检查。
- shared_mutex：在异常安全之外检查锁内状态、不变量和解锁后的借用生命周期。
- epoll LT / ET：把资源拥有关系应用到文件描述符、连接关闭和错误路径。
- Order Book：理解多字段更新的一致性要求，再分析批量行情更新能否部分生效。

#### 分层面试题

先用 L1 检查所有权、保证等级与 `noexcept`，再用 L2 沿构造、迁移和提交路径解释失败后留下的状态。L3 要给出恢复边界、测试方案或测量范围。回答工程题时写清“哪些对象不变、哪些外部效果不受该保证覆盖”，并说明所需前提。

### 配套代码示例

文件：`raii-exception-safety.cpp`

~~~~cpp
#include <array>
#include <cassert>
#include <cstddef>
#include <iostream>
#include <memory>
#include <span>
#include <stdexcept>
#include <type_traits>
#include <utility>
#include <vector>

struct InjectedFailure {};

// Test-only counters. All tests are single-threaded and keep at most two resources.
struct Resource {
    static inline int live = 0;
    static inline std::array<int, 2> released{};
    static inline std::size_t released_count = 0;
    int id;

    explicit Resource(int value) noexcept : id(value) { ++live; }
    Resource(const Resource&) = delete;
    Resource& operator=(const Resource&) = delete;
    ~Resource() noexcept {
        assert(live > 0);
        assert(released_count < released.size());
        released[released_count++] = id;
        --live;
    }

    static void reset_trace() noexcept {
        assert(live == 0);
        released.fill(0);
        released_count = 0;
    }
};

std::unique_ptr<Resource> acquire(int id, bool fail) {
    if (fail) throw InjectedFailure{};
    return std::make_unique<Resource>(id);
}

class Session {
    std::unique_ptr<Resource> first_;
    std::unique_ptr<Resource> second_;

public:
    static inline int destructor_calls = 0;

    // 1: first acquisition; 2: second acquisition; 3: constructor body.
    explicit Session(int fail_at)
        : first_(acquire(1, fail_at == 1)),
          second_(acquire(2, fail_at == 2)) {
        if (fail_at == 3) throw InjectedFailure{};
    }
    ~Session() noexcept { ++destructor_calls; }
};

class Ledger {
    std::vector<int> entries_;

    static void checkpoint(std::size_t completed, std::size_t fail_after) {
        if (completed == fail_after) throw InjectedFailure{};
    }

    static void validate(int entry) {
        if (entry < 0) throw std::invalid_argument("negative entry");
    }

public:
    // Return an owning snapshot: no borrowed views survive a successful commit.
    [[nodiscard]] std::vector<int> snapshot() const { return entries_; }

    // On failure, a prefix may remain. Every stored entry is nonnegative.
    void append_basic(std::span<const int> batch, std::size_t fail_after) {
        std::size_t completed = 0;
        for (int entry : batch) {
            checkpoint(completed, fail_after);
            validate(entry);
            entries_.push_back(entry);
            ++completed;
        }
        checkpoint(completed, fail_after);
    }

    // On failure, entries_ is unchanged. The allocator is std::allocator<int>.
    void append_strong(std::span<const int> batch, std::size_t fail_after) {
        auto staged = entries_;
        std::size_t completed = 0;
        for (int entry : batch) {
            checkpoint(completed, fail_after);
            validate(entry);
            staged.push_back(entry);
            ++completed;
        }
        checkpoint(completed, fail_after);
        static_assert(noexcept(entries_.swap(staged)));
        entries_.swap(staged);
    }
};

void test_construction_cleanup() {
    Session::destructor_calls = 0;
    for (int fail_at = 1; fail_at <= 3; ++fail_at) {
        Resource::reset_trace();
        bool caught = false;
        try {
            Session session(fail_at);
        } catch (const InjectedFailure&) {
            caught = true;
        }
        assert(caught);
        assert(Resource::live == 0);
        assert(Session::destructor_calls == 0);
        const auto count = static_cast<std::size_t>(fail_at - 1);
        assert(Resource::released_count == count);
        if (fail_at == 2) assert(Resource::released[0] == 1);
        if (fail_at == 3) {
            assert(Resource::released[0] == 2);
            assert(Resource::released[1] == 1);
        }
    }
    Resource::reset_trace();
    {
        Session session(0);
        assert(Resource::live == 2);
    }
    assert(Session::destructor_calls == 1);
    assert(Resource::live == 0);
    assert(Resource::released_count == 2);
    assert(Resource::released[0] == 2 && Resource::released[1] == 1);
}

void test_owner_transfer() {
    Resource::reset_trace();
    {
        auto owner = acquire(7, false);
        auto receiver = std::move(owner);
        assert(!owner && receiver && receiver->id == 7);
        assert(Resource::live == 1);
        receiver.reset();
        receiver.reset();
        assert(Resource::live == 0);
        assert(Resource::released_count == 1);
    }
    assert(Resource::released_count == 1);
}

void test_guarantees() {
    constexpr std::array seed{10};
    constexpr std::array batch{20, 30, 40};
    constexpr std::size_t no_failure = batch.size() + 1;
    for (std::size_t fail_after = 0; fail_after <= batch.size(); ++fail_after) {
        Ledger strong;
        strong.append_strong(seed, no_failure);
        const auto before = strong.snapshot();
        bool caught = false;
        try {
            strong.append_strong(batch, fail_after);
        } catch (const InjectedFailure&) {
            caught = true;
        }
        assert(caught && strong.snapshot() == before);

        Ledger basic;
        basic.append_basic(seed, no_failure);
        caught = false;
        try {
            basic.append_basic(batch, fail_after);
        } catch (const InjectedFailure&) {
            caught = true;
        }
        assert(caught);
        auto expected = before;
        for (std::size_t i = 0; i < fail_after; ++i) expected.push_back(batch[i]);
        assert(basic.snapshot() == expected);
        basic.append_basic(seed, no_failure);
        expected.push_back(10);
        assert(basic.snapshot() == expected);
    }

    Ledger ledger;
    ledger.append_strong({}, no_failure);
    assert(ledger.snapshot().empty());
    ledger.append_strong(batch, no_failure);
    const std::vector<int> expected{20, 30, 40};
    assert(ledger.snapshot() == expected);
    constexpr std::array invalid{50, -1, 60};
    bool caught = false;
    try {
        ledger.append_strong(invalid, no_failure);
    } catch (const std::invalid_argument&) {
        caught = true;
    }
    assert(caught && ledger.snapshot() == expected);
    ledger.append_strong({}, no_failure);
    assert(ledger.snapshot() == expected);
}

int main() {
    static_assert(std::is_nothrow_destructible_v<Resource>);
    static_assert(std::is_nothrow_move_constructible_v<std::unique_ptr<Resource>>);
    test_construction_cleanup();
    test_owner_transfer();
    test_guarantees();
    assert(Resource::live == 0);
    std::cout << "RAII cleanup, ownership transfer, basic/strong guarantees: OK\n";
}
~~~~

### 面试问答

#### RAII 如何处理提前 return 和异常离开作用域？

资源由已经构造完成的对象拥有，析构函数负责释放。正常离开作用域和向匹配处理器展开栈时都会执行相应析构，省去各出口的手动释放。终止进程等路径不保证执行这些析构。

#### RAII 管理的资源必须位于栈上吗？

不必。自动存储期的 unique_ptr 可以拥有动态分配对象，成员对象也能拥有文件或锁。需要保证拥有者按约定结束生命周期；只创建一个裸指针不会建立自动释放责任。

#### 基本异常保证允许失败后留下哪些变化？

允许状态变化，但组件不变量必须成立且不能泄漏资源。demo 的基本保证批量追加在失败后保留已经追加的非负整数前缀，仍可继续追加；基本保证本身不承诺保留原值或某个固定前缀。

#### 强异常保证是否要求函数内部从不修改数据？

不要求。可以修改私有临时副本，完成后再提交，也可以用不会失败的操作回滚。要求的是抛出异常后，契约涵盖的可观察状态保持调用前的值；成功调用当然可以改变状态。

#### noexcept 函数能否调用可能抛异常的函数？

可以，编译器不因此一律拒绝程序。它可以在内部捕获并处理异常；若异常传播越过 noexcept 函数边界，将调用 std::terminate。标注 noexcept 不会使分配等操作自动成功。

#### 为什么获取资源后应立即交给拥有者对象？

裸资源获取成功到建立拥有者之间若执行了可抛操作，异常会绕过尚未建立的清理责任。使用 make_unique 或让资源包装器在构造时接管，可以缩短或消除这段无人负责释放的路径。

#### Session 第二个成员获取失败时，谁负责释放第一个成员？

first_ 已完成构造，异常展开会析构它并删除所拥有的 Resource；second_ 没有完成构造。Session 的非委托构造函数失败，所以不调用 Session 析构函数。清理依靠已完成成员自己的析构。

#### 为什么两个具有强保证的 push_back 不能自动组成一次强保证批量操作？

第二次 push_back 失败只需保留第二次调用前的状态，第一次成功的追加仍然存在。要保证整个批量失败后无效果，需把批量作为一个事务边界，用暂存副本或可靠回滚恢复调用批量前的状态。

#### 暂存副本加 swap 的强保证证明依赖哪些条件？

准备期间不能修改原状态，提交必须符合前置条件且不能抛出，提交后的旧状态清理也不能抛出。demo 使用 vector<int> 和默认分配器满足 swap 条件；更换为有状态分配器后还需核对传播规则与相等性。

#### 栈展开中的析构抛出异常，与普通作用域退出时抛出有何区别？

析构函数若为 noexcept，异常逃出即调用 terminate。显式允许抛出的析构在普通退出时可以传播异常，但在已有异常导致的栈展开中再次让异常逃出也会 terminate。因此资源清理应避免抛出，错误另由显式操作报告。

#### 为什么 vector 对可能抛出的移动构造需要额外考虑？

迁移旧元素时，已经移动过的源元素可能改变；后续移动失败后未必能够无异常地恢复。C++20 对尾部单元素插入在可复制插入或不抛移动等条件下给出无效果保证；不可复制元素的移动构造抛出时，相关条文允许效果未指定。

#### 为什么强保证函数成功提交后，旧元素引用仍可能悬空？

强保证约束失败路径。暂存副本与原 vector 交换后，旧元素位于临时 vector 中；临时对象销毁时旧元素被销毁。demo 返回拥有数据的 snapshot 避免暴露借用引用，接口若允许借用必须说明成功调用的失效规则。

#### 风控配置更新怎样同时处理验证失败与读线程访问？

在未发布的新配置上完成解析和跨字段校验，失败时保留旧配置。发布需使用锁或已证明正确的同步协议，旧版本还要等读者结束访问才回收。局部 swap 的异常安全证明不能替代并发发布与生命周期证明。

#### 订单已发送后本地记录更新失败，可以靠析构回滚吗？

析构只能执行本地清理，不能撤销对端已收到的订单。系统需保留可恢复的订单标识与状态，区分未发送和发送结果未知，再依据协议通过查询、回报或幂等重试核对；直接重发可能产生重复订单。

#### 如何测试一个声称提供强保证的批量更新函数？

先保存调用前状态，在每个已识别的可抛步骤注入失败，捕获后比较完整可观察状态并核对资源计数。还需测试成功与空输入，并把分配、元素复制和回滚失败纳入覆盖设计；当前 demo 的检查点未穷举内存分配失败。

#### 低延迟热路径采用复制后提交，需要测量哪些成本？

除提交时间，还要测复制、分配、旧数据销毁与释放发生在哪个线程，记录端到端 p50/p99/p99.9、吞吐及峰值内存。按状态规模和批量长度扫描，分别测成功和失败路径；swap 为常数复杂度不代表整个调用为常数复杂度。

#### close 或 flush 失败需要业务处理时，RAII 接口应如何设计？

提供可检查结果的显式 close、flush 或 commit，让调用者在仍能采取行动时处理失败；析构承担不抛出的兜底释放。明确失败后是否仍拥有资源及能否重试，并按具体系统 API 定义，不能把所有 close 错误都当作安全重试。

#### 用回滚日志替代整份复制，怎样避免回滚再次失败？

修改前先准备足够的撤销记录，确保记录写入失败时尚未改原状态；记录必须能用不分配且不抛出的操作恢复。若元素赋值、日志增长或释放会抛出，需调整表示或降低保证，不能靠 catch 后重试就声称强保证。

## 模板与 concepts：约束接口和实例化边界

### 专题说明

#### 30 秒面试回答

函数模板根据模板实参形成特化，按需要实例化声明或函数体。C++20 concepts 把类型与表达式要求写在接口上；约束不满足时，相应函数不能成为可行候选。`requires` 能检查调用是否有效、结果类型和异常规格，但不会验证价格范围、比较关系或线程安全。模板体错误也不一定能被约束检查提前发现。

#### 核心概念

本章只讨论 C++20 中的接口约束、实例化和重载选择，不展开模板元编程工具箱。`template<QuoteLike T>` 表示 `T` 必须满足 `QuoteLike`；它没有要求 `T` 继承某个基类，也没有创建运行时接口对象。

`requires` 有两个位置相邻但作用不同的用法。requires 子句关联到声明，决定其约束；requires 表达式用一组需求计算 `bool` 值，可以作为 concept 的定义。`requires requires(T x) { x.f(); }` 中，第一个关键字引入子句，第二个引入表达式。requires 表达式规范 给出了四类需求：

| 需求     | 示例形式                                                        | 检查内容                                             |
| -------- | --------------------------------------------------------------- | ---------------------------------------------------- |
| 简单需求 | `quote.bid_ticks();`                                            | 该表达式是否合法，不要求其结果为 true                |
| 类型需求 | `typename T::price_type;`                                       | 类型名是否有效；仅写一个类模板特化名不要求其完整定义 |
| 复合需求 | `{ quote.bid_ticks() } noexcept -> std::same_as<std::int64_t>;` | 表达式有效，且不潜在抛出，结果类型满足后面的约束     |
| 嵌套需求 | `requires std::same_as<typename T::price_type, std::int64_t>;`  | 指定约束必须成立                                     |

需求中的表达式不求值。`requires(const T& quote)` 引入的是检查时使用的局部参数记号，没有为它分配存储或构造对象。因此，写出这种参数不要求 `T` 可默认构造。

复合需求检查的是 `decltype((表达式))`。返回 `int64_t` 的 getter 与返回 `const int64_t&` 的 getter 不会同时满足 `same_as<int64_t>`。换成 `convertible_to<int64_t>` 会接受更多类型，但转换合法仍不能证明价格单位和范围符合业务约定。标准概念的定义和语义见 language-related concepts。

#### 原理深入

##### 约束通过后，函数体仍有工作要检查

模板的非依赖名称与语法可以在模板定义阶段检查，依赖模板参数的操作则可能要等具体类型已知。实例化也有粒度：需要类模板特化的完整类型时，并不意味着同时实例化所有普通成员函数体；函数定义在程序语义要求时才实例化。边界见 模板名称解析 和 隐式实例化。

示例的 `body_checked_later(T)` 显式声明返回 `int`。在 `requires` 中形成 `body_checked_later(value)` 调用时，无须靠函数体推导结果类型，所以 `DeclarationCallable<int>` 为 true。实际调用才暴露函数体中的 `value.missing()` 错误。把返回类型改成需要推导的 `auto`，可能让检查表达式时就触发函数体实例化。不能把“表达式能形成”理解成“所有被调用实现均已验证”。

SFINAE 在对应替换的直接上下文中把不适用的模板排除，例如检测 `decltype(q.bid_ticks())` 的偏特化无法匹配没有该成员的类型。它不会普遍隐藏函数体错误，替换过程中触发的其他模板实例化也可能产生硬错误。模板实参推导 明确区分直接上下文与这些副作用。concepts 提供可命名的约束和约束排序，但相同的工程要求仍然存在：检测接口，同时编译实际调用。

##### 短路有用，但受检查上下文限制

`HasPriceType<T> && std::integral<typename T::price_type>` 先检查左边。若类型没有 `price_type`，合取不满足，不再检查右侧的满足性。析取在左侧满足时也不再检查右侧。requires 需求序列按词法顺序进行替换与检查，一旦确定结果便停止。可以把便宜的存在性检查放在依赖它的后续检查之前，规则见 约束逻辑操作。

这类行为需要放在适当的模板上下文中理解。直接在普通作用域写 `requires(int value) { value.bid_ticks(); }`，其中的非法表达式是编译错误，不会得到一个可供使用的 false。对于任何模板实参替换都必然失败的需求，C++20 还规定了 ill-formed, no diagnostic required（IFNDR）的情形；编译器不拒绝也不能证明程序合法。

约束规范化发生在满足性检查之前。若展开 concept 时，参数映射自身形成了非法类型，例如“指向引用的指针”，不能用右侧 `|| true` 来补救。相关规则见 constraint normalization。本章的预期失败测试只使用要求诊断的错误，不把 IFNDR 当作必须报错的测试。

##### 约束重载按原子来源排序

示例先定义 `QuoteLike`，再定义 `NoThrowQuote = QuoteLike<T> && ...`。两个 `route` 重载都能接受 `Quote`，但第二个沿用第一个的共同约束并增加无异常调用要求，在相同参数匹配条件下更受约束。`PotentiallyThrowingQuote` 只满足前者，因此选择一般版本。

这种 subsumption 关系建立在规范化后的原子约束及其参数映射上。两个原子要有相同的表达式来源和符合规则的参数映射，不能只看它们算出的 bool 值。若两个重载分别手写 `std::is_integral_v<T>` 与 `std::is_integral_v<T> && std::is_signed_v<T>`，重复拼写产生不同来源的原子；即使对 `int` 都为 true，也可能无法按约束排序，示例因此出现歧义。

命名 concept 能让复用处共享定义里的原子来源。它不会把任意等价布尔公式变成同一约束，编译器也不负责证明一般数学蕴含。准确规则见 原子约束 与 约束偏序。重载选择还受实参转换等其他规则影响，不能概括成“concept 写得越长就越优先”。

#### 数据结构/系统内部实现

理解编译过程时，可以把每个候选看作“声明、待替换的模板参数、关联约束及必要时才检查的定义”。调用点推导参数，检查相应候选的约束满足性，再依据重载规则比较可行候选；需要函数定义或返回类型推导时，继续实例化实现。这个顺序描述依赖关系，不规定编译器必须使用某种内部容器或缓存布局。

约束规范化保留合取、析取和原子条件；concept 的名字会展开到定义中的约束及参数映射。复合需求里的 `noexcept` 检查调用表达式的异常性质，不会执行 getter 验证它实际是否抛出，也不会自动给外层函数添加 `noexcept`。示例 `checked_spread` 可以接受潜在抛出的 getter，相应异常按普通调用传播。

满足编译器检查的条件，不等于履行所有语义约定。标准库对部分概念另有等价保持、稳定性等要求，equality preservation 也给出“satisfies 但不 models”的区别。本文自定义 `QuoteLike` 没有宣称自动获得这些性质：两个 getter 可能来自不同快照，返回值可能倒挂，方法也可能借助 `mutable` 改动状态。程序必须另行规定哪些行为被允许。

#### C++ runnable demo

示例为一个本地报价检查器。`QuoteLike` 要求价格类型和两个 const getter 的结果都是 `int64_t`；`NoThrowQuote` 增加无异常调用要求。静态断言覆盖缺成员、错误结果类型、仅非 const 成员、潜在抛出 getter，以及正反重载选择。运行时才检查具体价格是否符合本例约定。

```cpp include=examples/templates-concepts.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/templates-concepts.cpp -o /tmp/concepts-demo
/tmp/concepts-demo
```

正常输出 `concept checks passed; total spread=3`。本例人为限定价格为 `0` 到 `1,000,000,000` 的整数 ticks，先验证范围和顺序，再计算差值，以免产生有符号溢出；这个范围和非负假设不代表所有市场。三条固定样本的总和有界，断言检查零价差、允许的最大价差、倒挂、负值和超过上限。

文件里的四个宏仅供独立的失败编译实验。默认未定义这些宏，所以普通构建和 CodeLAB 可正常运行。以下命令均预期编译器非零退出，不生成待运行程序：

```bash
g++ -std=c++20 -Wall -Wextra -Wpedantic -Werror -fsyntax-only -DCONCEPTS_FAIL_CONSTRAINT examples/templates-concepts.cpp
g++ -std=c++20 -Wall -Wextra -Wpedantic -Werror -fsyntax-only -DCONCEPTS_FAIL_SUBSUMPTION examples/templates-concepts.cpp
g++ -std=c++20 -Wall -Wextra -Wpedantic -Werror -fsyntax-only -DCONCEPTS_FAIL_NON_TEMPLATE examples/templates-concepts.cpp
g++ -std=c++20 -Wall -Wextra -Wpedantic -Werror -fsyntax-only -DCONCEPTS_FAIL_BODY examples/templates-concepts.cpp
```

| 宏                           | 应核对的失败原因                                               |
| ---------------------------- | -------------------------------------------------------------- |
| `CONCEPTS_FAIL_CONSTRAINT`   | `MissingAsk` 不满足 `QuoteLike`，`checked_spread` 没有匹配调用 |
| `CONCEPTS_FAIL_SUBSUMPTION`  | 手写条件的原子来源不同，`ambiguous(1)` 调用有歧义              |
| `CONCEPTS_FAIL_NON_TEMPLATE` | 模板外需求直接访问 `int` 的不存在成员                          |
| `CONCEPTS_FAIL_BODY`         | 真正实例化 `body_checked_later<int>` 时，函数体访问不存在成员  |

这些诊断已用 GCC 13.3 验证，其他编译器的措辞和回溯长度可以不同。检查失败原因，而不要只把任意非零退出都算通过。程序是可移植 C++20 教学例，不含网络输入、序列恢复或并发快照协议；`nullopt` 只表示本例价格验证失败，不是完整的交易错误模型。

#### 高频追问

“约束和 `if constexpr` 该选哪一个？”用约束描述函数接受什么接口，用 `if constexpr` 在已接受的类型上选择实现分支。后者本身不让外层函数退出重载候选。模板实例化时，依赖条件选定后丢弃的分支可不实例化；这不允许随意写非依赖语法错误。规则见 `constexpr if`。

“没有 `noexcept` 的 getter 必须被拒绝吗？”由接口决定。若调用者允许异常传播，`QuoteLike` 即可描述本例读取操作。只有算法或调用边界需要非抛出操作时才使用 `NoThrowQuote`。即使 getter 是 `noexcept`，也不能由此推断它不分配、不阻塞或执行时间有上界。

“requires 里写 `std::is_integral_v<T>;` 为什么没筛掉 double？”简单需求只要求表达式合法。示例 `IntegralSpelling<double>` 为 true，而含嵌套需求的 `ReallyIntegral<double>` 为 false。检查布尔条件的值与检查表达式能否写出来，是两种需求。

#### 容易答错的点

- 对 concept 的一次正面断言，只覆盖一个模板实参组合。它没有测试完整类型集合，更没有执行业务操作。
- `requires(const T& x)` 没有创建 `T` 对象，不自动要求默认构造；`x` 的 const 和引用性质却会影响成员查找与重载。
- 类型需求只检查类型名；检查 `typename Wrapper<T>;` 不等于已经编译 `Wrapper<T>` 的全部成员实现。
- `same_as` 的精确匹配包括引用性质。把可转换返回值直接当成精确返回值，会误判适配器是否满足约束。
- `noexcept` 约束不验证线程安全、内存分配或行情一致性，也不会自动改变调用者的异常规格。
- 把同一段表达式复制到不同 concept 或重载处，可能改变原子约束身份。修改约束时应重新编译重载调用矩阵。

#### 性能分析

约束满足性和重载选择在编译期完成，本身不增加逐条行情消息的运行时类型检查。实际函数仍要读取数据、验证价格并计算结果；模板参数已知给编译器提供了静态选择和内联机会，但不保证最终必定内联或比虚函数快。

对本例单条报价，调用次数和算术次数为常数；处理 `n` 条报价为 `O(n)`。这个成本还依赖 getter 的实现。concept 没有声明 getter 必须常数时间，不能从它的签名推出任意适配器的端到端复杂度。

编译成本应分别看源文件解析、约束检查、实例化与优化。比较 SFINAE 和 concepts 两种接口时，固定编译器、优化级别、类型集合、翻译单元与缓存条件，记录全量和增量构建时间、峰值内存、目标文件大小。GCC 的 `-ftime-report` 可辅助查看编译阶段耗时；工具版本影响报告分类，应保存原始输出。本文没有报告编译性能实测，也不承诺改用 concepts 会缩短构建时间。

类型种类很多时，重复实例化和代码体积值得检查。把不依赖具体类型的算法提取到普通函数，或在模块边界转换成统一数据结构，可以减少部分重复；类型擦除还可以在运行时选择实现，但需要评估间接调用、存储与销毁约定，某些实现也会分配内存。对比时同时观察真实调用分布、吞吐与 p99/p99.9，以及代码体积对指令缓存的影响。

#### Quant/Low-Latency 场景

同一策略可能读取回放报价、模拟报价和实时接收后的本地快照。模板适配器可以要求它们提供相同的 const getter 与价格类型，在编译期发现某个适配器缺少字段或返回了浮点结果。约束应贴近算法实际调用；只读取引用时，额外要求默认构造或复制会排除本来可用的资源拥有者。

进入计算前仍须明确 tick 单位、价格边界、快照有效性和借用寿命。两个 getter 分别从会变化的共享对象读取，即使类型和 `noexcept` 都符合要求，也可能混合不同版本的 bid/ask。可在上游先形成一致快照再调用算法；缺口、过期或非法数据按链路约定拒绝或恢复，不能因为通过 concept 就继续用于下单。

若适配器集合在构建时已知且数量有限，模板能保留静态接口。若要加载运行时插件，可将受约束的模板用于适配层内部，在外部暴露有明确所有权和 ABI 约定的接口。类型擦除不会自行保证跨编译器二进制兼容，接口版本和对象销毁方仍要单独设计。

#### 相关专题

- move 与值类别：约束中的 const、引用和表达式结果类型会影响可调用性。
- RAII 与异常安全：区分非抛出接口、失败回滚和资源回收。
- vector 失效边界：容器对元素操作的要求，还需要结合实例化路径和异常保证分析。
- Order Book：接口类型检查之后，继续检查行情数据和状态更新语义。

#### 分层面试题

L1 要能把约束语法对应到具体检查；L2 沿模板替换、重载与函数体实例化解释成功或失败；L3 用调用类型矩阵、失败编译实验和业务输入验证接口演进。分析报错时说明它发生在哪个阶段，以及哪些错误必须被诊断。

### 配套代码示例

文件：`templates-concepts.cpp`

~~~~cpp
#include <array>
#include <cassert>
#include <concepts>
#include <cstdint>
#include <iostream>
#include <optional>
#include <type_traits>
#include <utility>

namespace {

template<class T>
concept HasBid = requires(const T& quote) { quote.bid_ticks(); };

template<class T>
concept QuoteLike = requires(const T& quote) {
    typename T::price_type;
    requires std::same_as<typename T::price_type, std::int64_t>;
    { quote.bid_ticks() } -> std::same_as<std::int64_t>;
    { quote.ask_ticks() } -> std::same_as<std::int64_t>;
};

template<class T>
concept NoThrowQuote = QuoteLike<T> && requires(const T& quote) {
    { quote.bid_ticks() } noexcept;
    { quote.ask_ticks() } noexcept;
};

struct Quote {
    using price_type = std::int64_t;
    std::int64_t bid;
    std::int64_t ask;
    constexpr std::int64_t bid_ticks() const noexcept { return bid; }
    constexpr std::int64_t ask_ticks() const noexcept { return ask; }
};

struct PotentiallyThrowingQuote {
    using price_type = std::int64_t;
    std::int64_t bid_ticks() const { return 10; }
    std::int64_t ask_ticks() const { return 12; }
};

struct MissingAsk {
    using price_type = std::int64_t;
    std::int64_t bid_ticks() const { return 10; }
};

struct WrongPrice {
    using price_type = double;
    double bid_ticks() const { return 1.0; }
    double ask_ticks() const { return 2.0; }
};

struct MutableOnly {
    using price_type = std::int64_t;
    std::int64_t bid_ticks() { return 10; }
    std::int64_t ask_ticks() { return 12; }
};

static_assert(HasBid<Quote> && HasBid<MissingAsk>);
static_assert(!HasBid<int>);
static_assert(QuoteLike<Quote> && NoThrowQuote<Quote>);
static_assert(QuoteLike<PotentiallyThrowingQuote>);
static_assert(!NoThrowQuote<PotentiallyThrowingQuote>);
static_assert(!QuoteLike<MissingAsk> && !QuoteLike<WrongPrice>);
static_assert(!QuoteLike<MutableOnly> && !QuoteLike<int>);

// A simple requirement only asks whether this expression is well-formed.
template<class T>
concept IntegralSpelling = requires { std::is_integral_v<T>; };
template<class T>
concept ReallyIntegral = requires { requires std::is_integral_v<T>; };
static_assert(IntegralSpelling<double>);
static_assert(!ReallyIntegral<double> && ReallyIntegral<int>);

template<class T>
concept HasPriceType = requires { typename T::price_type; };
template<class T>
concept IntegralPrice = HasPriceType<T> && std::integral<typename T::price_type>;
static_assert(IntegralPrice<Quote>);
static_assert(!IntegralPrice<int> && !IntegralPrice<WrongPrice>);

template<class T, class = void>
struct LegacyHasBid : std::false_type {};
template<class T>
struct LegacyHasBid<T, std::void_t<decltype(std::declval<const T&>().bid_ticks())>>
    : std::true_type {};
static_assert(LegacyHasBid<Quote>::value && !LegacyHasBid<int>::value);

template<QuoteLike T>
constexpr int route(const T&) { return 1; }
template<NoThrowQuote T>
constexpr int route(const T&) { return 2; }
static_assert(route(Quote{10, 12}) == 2);
static_assert(route(PotentiallyThrowingQuote{}) == 1);

// This teaching model accepts nonnegative ticks up to this local limit.
constexpr std::int64_t max_demo_ticks = 1'000'000'000;

template<QuoteLike T>
std::optional<std::int64_t> checked_spread(const T& quote) {
    const auto bid = quote.bid_ticks();
    const auto ask = quote.ask_ticks();
    if (bid < 0 || ask < 0 || bid > max_demo_ticks || ask > max_demo_ticks || ask < bid) {
        return std::nullopt;
    }
    return ask - bid;
}

// An explicit return type lets callers form this expression without its body.
template<class T>
int body_checked_later(T value) { return value.missing(); }
template<class T>
concept DeclarationCallable = requires(T value) { body_checked_later(value); };
static_assert(DeclarationCallable<int>);

// These modes are intentionally ill-formed and are never enabled for the demo.
#if defined(CONCEPTS_FAIL_SUBSUMPTION)
template<class T> requires std::is_integral_v<T>
constexpr int ambiguous(T) { return 1; }
template<class T> requires (std::is_integral_v<T> && std::is_signed_v<T>)
constexpr int ambiguous(T) { return 2; }
static_assert(ambiguous(1) == 2);
#endif

#if defined(CONCEPTS_FAIL_NON_TEMPLATE)
constexpr bool outside_template = requires(int value) { value.bid_ticks(); };
#endif

} // namespace

int main() {
#if defined(CONCEPTS_FAIL_BODY)
    (void)body_checked_later(1);
#endif
#if defined(CONCEPTS_FAIL_CONSTRAINT)
    (void)checked_spread(MissingAsk{});
#endif

    assert(checked_spread(Quote{10, 12}) == 2);
    assert(checked_spread(PotentiallyThrowingQuote{}) == 2);
    assert(checked_spread(Quote{0, 0}) == 0);
    assert(checked_spread(Quote{0, max_demo_ticks}) == max_demo_ticks);
    assert(!checked_spread(Quote{12, 10}));
    assert(!checked_spread(Quote{-1, 10}));
    assert(!checked_spread(Quote{0, max_demo_ticks + 1}));

    const std::array<Quote, 3> batch{{{10, 12}, {20, 21}, {0, 0}}};
    std::int64_t total = 0;
    for (const auto& quote : batch) {
        const auto spread = checked_spread(quote);
        assert(spread.has_value());
        total += *spread;
    }
    assert(total == 3);
    std::cout << "concept checks passed; total spread=" << total << '\n';
}
~~~~

### 面试问答

#### concept 给函数模板增加了什么，是否会在运行时检查每个对象？

concept 为模板参数命名一组编译期约束，函数关联约束不满足时不能作为可行候选。它不在运行时逐个检查对象；同一报价类型既可能含正常价格，也可能含倒挂或越界价格，这些值仍需运行时处理。

#### requires 子句与 requires 表达式分别放在哪里、表示什么？

requires 子句把约束关联到模板或模板化函数声明；requires 表达式通过一组需求形成 bool 值，可用来定义 concept。requires requires(T x) { x.f(); } 中，第一个引入子句，第二个开始表达式。

#### requires 表达式中的四类需求各检查什么？

简单需求检查表达式是否合法，类型需求检查类型名是否有效，复合需求可继续检查 noexcept 和表达式结果类型，嵌套需求要求另一个约束成立。这些被检查的表达式不会为了检查而在运行时执行。

#### requires { std::is_integral_v<T>; } 能排除 double 吗？

不能。这里是简单需求，只要求 std::is_integral_v<T> 这个表达式能形成，结果为 false 仍然合法。要限制整数，可用 std::integral<T>，或在需求体内写 requires std::is_integral_v<T>; 作为嵌套需求。

#### requires(const T& x) 与 requires(T& x) 会筛出同一组接口吗？

不一定。const 左值只能调用相应的 const 可用成员，非 const 左值还可能匹配可写或不同引用限定的重载。约束应模拟函数体实际使用的 cv 和值类别，否则检查通过也未必能执行函数体中的调用。

#### 复合需求的 same_as<int64_t> 和 convertible_to<int64_t> 有什么区别？

same_as 要求 decltype((表达式)) 恰好是 int64_t，引用和 const 差异也会影响结果。convertible_to 允许符合要求的隐式和显式转换，并有转换结果一致等语义要求；它不自动检查价格单位、数值范围或业务允许的舍入。

#### 一个函数调用在 requires 中合法，为什么实际调用仍可能编译失败？

检查可能只需要函数声明，不需要实例化函数体。示例 body_checked_later 显式返回 int，因此 int 实参能形成调用表达式；真正调用时才实例化 value.missing()，随后报错。若返回类型由 auto 推导，检查时就可能需要实例化函数体。

#### SFINAE 能否把模板函数体中的所有错误都变成候选移除？

不能。SFINAE 针对相应替换的直接上下文，函数体错误或替换时触发的其他实例化错误可能是硬错误。concepts 提供显式约束与约束排序，但也不把任意函数体错误变成 false；应把接口真正需要的操作放进约束并独立编译函数体。

#### 先检查 HasPriceType<T> 再检查 T::price_type 是整数，为什么有用？

约束合取按从左到右检查，左侧不满足时不再检查右侧满足性，因此可先建立右侧访问嵌套类型所需的前提。requires 需求序列也按词法顺序停止检查；这不允许模板外非法表达式，也不能用短路修复约束规范化时的非法参数映射。

#### 为什么复制同一段布尔条件并加一个条件，不一定得到更受约束的重载？

subsumption 按规范化后的原子约束身份和逻辑结构排序，不做一般数学蕴含证明。两个位置各写一次 is_integral_v<T>，原子约束来源不同。共享命名 concept 后，在它上面合取额外条件，才能在相应参数映射下保留可识别的共同原子。

#### 把检查写进 if constexpr 和写成函数 requires，有什么调用层面的差别？

函数约束在候选可行性检查中参与筛选；if constexpr 在被选中模板的函数体内选择实现分支。一个没有接口约束的模板不会因为某分支不适用就自动退出重载。模板内丢弃的依赖分支可不实例化，但非依赖错误仍需合法。

#### QuoteLike<Quote> 为 true 为什么不能证明报价没有倒挂或读取副作用？

QuoteLike 只声明嵌套类型、const 调用和返回类型要求，没有证明 bid 小于等于 ask，也不执行 getter 检查副作用。即使加 noexcept，也只排除潜在抛出表达式，不验证报价一致性或延迟。语义约定要用说明、审查和适当的运行时验证落实。

#### 大型模板库换成 concepts 后，如何评估编译成本是否改善？

固定编译器、优化级别和类型集合，分别测全量构建、典型头文件修改后的增量构建、峰值内存和目标文件大小。使用编译器阶段报告定位解析、实例化或优化成本，并重复测量。约束能减少某些候选工作，但不能据此承诺整个构建更快。

#### 行情适配器什么时候保留模板，什么时候考虑类型擦除边界？

编译期已知且数量有限的适配器可保留模板以便静态选择和潜在内联；运行时选择实现或需要减少接口暴露时，可在边界使用类型擦除。后者需要评估间接调用、所有权、可能的分配与 ABI 约定，不能只比较一段调用指令。

#### 通用算法的 concept 应要求默认构造和复制能力吗？

取决于算法真实使用的操作。若只借用 const 引用读取报价，额外要求默认构造和复制会拒绝可用适配器，并限制资源拥有者。约束还应明确返回值或借用引用、异常传播与所需值类别；不能用宽泛概念掩盖实际接口需要。

#### 给已有函数模板新增或加强 concept，为什么要做兼容性审查？

旧调用可能从可行变为不可行，也可能改选其他重载，甚至因为共同原子约束来源改变出现歧义。应编译代表性调用类型、检查重载返回类型和语义，并保留失败测试；库接口还要检查显式实例化和跨模块使用，不把约束改动当纯注释。

#### 怎样测试 concept，避免只有一种成功类型的 static_assert？

设计恰好缺一个能力的类型，例如缺 getter、返回类型错误、仅非 const 成员和潜在抛出成员；再验证重载选择及实际函数调用。需要诊断的失败用例单独编译并检查失败原因。无须诊断的 ill-formed 情形不能写成必须编译失败的可移植测试。

#### 报价 getter 都通过 concept 后，接入交易链路前还要验证哪些语义？

确认价格单位与范围、bid 和 ask 是否来自同一有效快照、借用数据的寿命以及调用是否会推进或消费底层流。检查缺口、过期和非法值的处理，并让错误阻止未经验证的数据进入下游。concept 的返回类型与 noexcept 检查不能证明这些条件。

## vector：扩容与迭代器失效边界

### 专题说明

#### 30 秒面试回答

`vector<T>`（不含 `bool` 特化）连续存储元素。成功重新分配后，所有元素引用、指针、迭代器和旧 `end()` 都失效；没有重新分配的插入只保留插入点之前的句柄，删除只保留删除点之前的句柄。`reserve` 可以减少扩容，不能阻止中间操作搬移元素，也不能让旧 `end()` 跨追加继续使用。

#### 核心概念

`size()` 是现有元素数量，`capacity()` 是不重新分配时可容纳的数量。合法元素访问范围是 `[0, size())`。空容器执行 `reserve(100)` 后仍没有可通过 `operator[]` 访问的元素；要增加元素应使用插入或 `resize`。`end()` 表示尾后位置，本来就不能解引用。

本文把指针、引用和迭代器统称为元素句柄。失效后不能继续把旧句柄当作原元素的访问凭据。尤其不要通过解引用旧指针、比较旧迭代器与新 `end()`，或打印悬空指针来“测试是否还好用”。地址数值没有变化，也不能替代容器的有效性规则。

以下讨论 C++20、正常满足元素类型要求的 `vector<T>`，操作结果表假设调用成功。`vector<bool>` 使用代理引用，不保证连续的 `bool` 对象存储，不能套用 `T&` 和 `T*` 的普通元素模型。见 vector 概览 与 bool 特化。

#### 原理深入

##### 先判断是否重新分配，再判断位置

重新分配要为元素取得新的存储，原有元素对象在迁移和清理后不再作为原句柄的目标。没有重新分配时，中间插入仍需要为新元素腾出位置，删除则需要让后缀向前接续。存储块保持不变，不代表每个位置仍对应原来的元素。

| 成功操作                                | 旧元素句柄                       | 旧 `end()` |
| --------------------------------------- | -------------------------------- | ---------- |
| `reserve(n)`，`n <= capacity()`         | 全部有效，`size` 不变            | 有效       |
| `reserve(n)`，`n > capacity()`          | 全部失效，`size` 不变            | 失效       |
| `push_back` / `emplace_back`，未扩容    | 全部有效                         | 失效       |
| 插入后新 `size` 超过原容量              | 全部失效                         | 失效       |
| 非空 `insert` / `emplace`，未扩容       | 仅插入点之前有效                 | 失效       |
| 非空范围 `erase`，或删除单元素          | 仅删除点之前有效                 | 失效       |
| 非空容器 `pop_back`                     | 仅被删除元素之前有效             | 失效       |
| `resize(n)`，`n == size()`              | 全部有效                         | 有效       |
| `resize(n)`，`n < size()`               | 仅保留的前缀有效，容量不变       | 失效       |
| `resize(n)`，`size() < n <= capacity()` | 旧元素句柄有效                   | 失效       |
| `resize(n)`，`n > capacity()`           | 全部失效                         | 失效       |
| `shrink_to_fit()`                       | 重新分配则全部失效，否则保持有效 | 同左       |

`erase(first, last)` 接受空范围，返回该位置；示例同时检查空容器上的空范围删除。单元素 `erase(end())`、空容器 `pop_back()` 不满足调用前提。删除所有元素的 `clear()` 结束所有元素生命周期；继续访问旧元素句柄无效。这些调用条件见 序列容器要求。

表中的规则来自 C++20 草案 容量操作 和 修改操作。赋值、`swap` 与带分配器的容器移动另有条款，本文不将这张表扩展为这些操作的规则。

##### 尾后位置也有生命周期边界

对 `{10, 20}` 追加 `30` 时，即使容量足够，旧 `end()` 也已经失效。把它看成“现在刚好指向 30”并继续使用，违反了插入规则。C++20 的 range-for 展开式 在循环开始时保存尾后迭代器，因此循环体持续追加同一个 vector 会破坏下一次边界比较。提前 `reserve` 只能处理可能的重新分配。

如果任务是“为原有每个元素追加一个计算结果”，可以先保存原始长度，使用下标循环，并在追加前把所需值复制到局部变量。这样扩容后下一轮从 vector 重新取值；新元素不进入本轮处理范围。若还要在中间插入或删除，下标与原对象的对应关系会改变，需要重新设计遍历策略。

##### 异常必须按具体操作判断

`reserve`、`shrink_to_fit` 和单参数 `resize` 在多数异常下保证无影响，但不可复制插入的 `T` 若在移动构造时抛出异常，不能使用这个保证。`reserve(n)` 在 `n > max_size()` 时抛 `length_error`；分配器也可能报告分配失败。按标准要求，“可复制插入”描述的是元素与分配器共同满足的构造要求，不只是检查一个复制构造函数声明。

尾部插入一个元素时，若 `T` 可复制插入，或 `is_nothrow_move_constructible_v<T>` 为真，抛异常后保证无影响。不可复制插入类型的移动构造若抛出，效果可能未指定（unspecified）。这不等于调用本身必然发生 UB，也不能据此假设原序列完整保留。中间插入和范围插入还涉及赋值或输入迭代器异常，不能照搬尾部单元素插入的保证。

`erase` 的后缀赋值可能抛出；标准没有为这种失败提供整体回滚承诺。需要事务式更新时，应先检查元素操作的异常规格，或在独立容器完成新状态后再提交。示例注入的是可复制元素在尾部构造失败，断言无影响只适用于这个明确条件。

#### 数据结构/系统内部实现

一个便于理解的实现模型是记录分配区起点、已构造元素的末尾和存储区末尾。`push_back` 有剩余容量时在末尾构造元素并推进逻辑末尾；容量不足时申请新区域、构造新元素与迁移旧元素，成功后释放旧区域。为处理参数引用已有元素和异常回滚，具体实现中的构造顺序会更细致，不能把这个模型当成可直接照抄的容器实现。

GCC 13.3 的 `stl_vector.h` 可以看到 `_M_start`、`_M_finish`、`_M_end_of_storage` 和 `_M_check_len` 等成员。它们解释该版本的布局与容量计算；标准不规定 vector 必须是三个裸指针，不规定对象字节大小，也不保证每次按两倍增长。

中间操作需要区分对象地址与业务身份。例如 `{A, B, C}` 在 `B` 前插入 `X`，结果为 `{A, X, B, C}`；原下标 1 现在代表 `X`。索引在纯扩容后仍能找回原序号，在插入、删除或排序后却不再稳定。需要跨操作引用订单时，可以使用业务 ID，并在重排后维护位置映射。

`span` 保存借用范围，不拥有 vector 的存储。一个覆盖原前缀的 span 在不扩容的尾部追加后仍覆盖原来的元素，长度也保持不变；底层元素失效后，span 不会自动修复。其所有权边界见 span 定义。

#### C++ runnable demo

程序用八组检查覆盖预留容量、追加、强制重新分配、resize、插入删除、遍历和异常。重新分配通过请求 `old_capacity + 1` 触发，不假设默认增长倍数；调用前只保存值与下标。失效句柄保留在局部变量中时，后续代码不再读取或操作它们。

```cpp include=examples/vector-invalidation.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/vector-invalidation.cpp -o /tmp/vector-demo
/tmp/vector-demo
```

成功输出 `vector boundary checks passed`。`erase_loop` 检查空输入、全删除、全保留和连续匹配；尾部构造失败检查 size、容量、内容和旧 `end()` 均保持。`reserve(max_size() + 1)` 的错误用例先排除加法溢出。`shrink_to_fit` 只检查合法容量范围，不要求请求必须兑现。

示例为可移植 C++20，不含计时结果、定制分配器或多线程访问。它没有执行失效迭代器来制造崩溃。可另用 AddressSanitizer/UBSan 和标准库调试迭代器检查误用，但工具未报告问题不能证明所有失效规则都得到遵守。

#### 高频追问

“换成 `emplace_back` 就不会失效了吗？”不会改变容量规则。原地构造可以省去某些临时对象，容量不足时仍需重新分配；没有重新分配时旧 `end()` 仍失效。是否省去一次构造还取决于实参形式和元素类型。

“为什么删除后要接住返回值？”`erase` 返回删除后接续位置的迭代器。删除末尾时返回新的 `end()`；删除中间时，循环下一次应检查刚移来的元素。若再执行一次 `++it`，就可能漏掉连续匹配的元素。逐项删除虽然容易写对，最坏成本仍可能达到二次量级。

“改存 `unique_ptr` 能保住什么？”unique_ptr 的移动构造转移所存指针，指向仍存活对象的 `Order*` 可跨 vector 扩容使用。指向 `unique_ptr` 槽位的迭代器仍会失效，删除拥有者也仍会销毁订单。需要把这两层生命周期写进接口约定。

#### 容易答错的点

- `reserve` 不构造可索引的新元素，也不设置容量上限；超出预留容量后 vector 仍可继续增长。
- 不扩容的中间插入会失效后缀句柄。只比较调用前后的 `capacity()` 无法判定每个句柄是否可用。
- `resize` 缩小会销毁元素。其容量不变不能作为旧尾部对象仍可访问的依据。
- `const_iterator` 只约束经该迭代器修改元素；其他可写别名仍能修改容器并使它失效。
- “移动更快”不足以判断扩容路径。实现需要结合异常保证选择迁移方式，不能断言所有元素都必定调用移动构造。
- 没有扩容也不自动获得线程安全；容量、长度和元素访问仍需要明确的所有权与同步协议。

#### 性能分析

设操作前有 `n` 个元素，插入 `k` 个元素，插入点之后有 `m` 个元素。不重新分配的插入为 `O(k + m)`；重新分配的插入为 `O(n + k)`。单次尾部追加最坏为线性，连续追加的摊还成本为常数。`reserve` 最多线性于当前元素数；重新分配的 `shrink_to_fit` 也为线性。

删除 `k` 个元素后，需要销毁 `k` 个对象，并对原删除区间之后的 `m` 个元素赋值，成本为 `O(k + m)`。尾部删除不搬移前缀。`resize` 缩小按删除数量销毁；增长在已有容量内按新增数量构造，重新分配时还需迁移旧元素。这里的复杂度以元素操作为单位，昂贵的构造、析构和分配仍会影响实际耗时。

反复从头部 `erase` 会反复搬移大段后缀，累计最坏为 `O(n²)`。如果谓词能一次确定待删除元素，C++20 `std::erase_if` 可通过保序的 `remove_if` 压紧保留元素，再删除尾部，整体线性。它仍会改变业务对象所在位置，需要同步更新外部索引。每次追加前都调用 `reserve(size() + 1)` 也可能因小步扩容产生二次量级搬移。

测量时保持元素类型、输入顺序、分配器和批量分布一致，对比按批预留与自然增长。逐次记录追加延迟和容量变化，分开统计扩容样本与普通样本，同时报告整体 p50、p99、p99.9、峰值容量和预分配成本。对很短的普通追加，计时器开销可能占主要部分，需要校准或用批量测量补充。本文没有提供性能实测，摊还复杂度也不承诺某次追加的延迟上界。

#### Quant/Low-Latency 场景

行情解码器可以把一个批次的消息写进 vector，完成后把 `span<const Message>` 借给同线程消费者。接口应规定消费者在返回前完成读取，之后解码器才可清空和复用缓冲区。若消费被移到异步线程，需交接拥有型批次或缓冲区租约，保证最后一个消费者完成前不改写或回收其存储。

预留容量能减少批次内的扩容，但不定义业务上限。系统若要求批次最多容纳 `B` 条消息，应在追加前检查上限，并明确拆批、拒绝或进入有界队列的行为。行情消息不能静默丢弃后继续更新一个声称完整的订单簿；发生无法处理的缺口时，应进入业务定义的失效和恢复流程。

对需要稳定订单地址的结构，`vector<unique_ptr<Order>>` 可以隔离拥有者移动与订单地址，但会引入独立分配和间接访问。连续存储值对象配合 ID 到下标的映射则有不同的局部性和维护成本。先说明取消订单、压紧存储和异步访问分别如何影响对象寿命，再测量所选方案的延迟分布。

#### 相关专题

- RAII 与异常安全：先区分资源回收与状态回滚，再判断容器操作失败后有哪些保证。
- move 与值类别：理解移动构造、复制路径和 `noexcept` 如何影响 vector 的迁移选择。
- shared_mutex：读多写少的边界：借用引用跨解锁后的有效性，需要同时检查容器修改和访问协议。
- Order Book：把位置失效落实到订单标识、状态更新和行情完整性。

#### 分层面试题

L1 检查操作后的有效范围；L2 要结合遍历、异常和视图解释代码能否继续执行；L3 要明确批次交接、超限处理与测量方法。回答操作题时先给出容量与位置条件，再判断要重新取得哪些句柄。

### 配套代码示例

文件：`vector-invalidation.cpp`

~~~~cpp
#include <cassert>
#include <cstddef>
#include <iostream>
#include <limits>
#include <span>
#include <stdexcept>
#include <vector>

namespace {

void reserve_and_append() {
    std::vector<int> values{10, 20};
    values.reserve(8);
    const auto capacity = values.capacity();
    auto first = values.begin();
    int* pointer = &values.front();
    int& reference = values.front();
    const auto old_end = values.end();

    values.reserve(capacity);
    values.reserve(0);
    assert(values.size() == 2 && values.capacity() == capacity);
    assert(first == values.begin() && pointer == &values.front());
    assert(reference == 10 && old_end == values.end());

    std::span<const int> prefix(values);
    values.push_back(30);
    // old_end is invalid now. Do not compare or dereference it.
    assert(values.capacity() == capacity);
    assert(*first == 10 && *pointer == 10 && reference == 10);
    assert(prefix.size() == 2 && prefix[1] == 20);
    assert(values.size() == 3 && values.back() == 30);
}

void forced_reallocation() {
    std::vector<int> values{11, 22, 33};
    const auto old_capacity = values.capacity();
    const std::size_t saved_index = 1;
    const int saved_value = values[saved_index];
    assert(old_capacity < values.max_size());

    // Save a value and index, not a borrowed pointer across reallocation.
    values.reserve(old_capacity + 1);
    assert(values.capacity() > old_capacity);
    assert(values.size() == 3 && values[saved_index] == saved_value);
    auto fresh = values.begin() + static_cast<std::ptrdiff_t>(saved_index);
    assert(*fresh == 22);
}

void resize_boundaries() {
    std::vector<int> values{1, 2, 3};
    values.reserve(8);
    const auto capacity = values.capacity();
    auto first = values.begin();
    int& reference = values.front();

    values.resize(1);
    assert(values.capacity() == capacity && *first == 1 && reference == 1);
    const auto unchanged_end = values.end();
    values.resize(values.size());
    assert(unchanged_end == values.end());

    values.resize(4);
    // unchanged_end is invalid after growth; first and reference remain valid.
    assert(values.capacity() == capacity && *first == 1 && reference == 1);
    assert((values == std::vector<int>{1, 0, 0, 0}));
    values.resize(0);
    assert(values.empty() && values.capacity() == capacity);
    // first and reference are no longer used.
}

void insert_and_erase() {
    std::vector<int> values{10, 20, 30};
    values.reserve(8);
    auto first = values.begin();
    int& reference = values.front();

    auto inserted = values.insert(values.begin() + 1, 15);
    assert(*first == 10 && reference == 10 && *inserted == 15);
    assert((values == std::vector<int>{10, 15, 20, 30}));

    auto next = values.erase(inserted);
    // inserted is invalid; erase returned a new iterator.
    assert(*first == 10 && reference == 10 && *next == 20);
    assert((values == std::vector<int>{10, 20, 30}));
    next = values.erase(values.end() - 1);
    assert(next == values.end());
    assert((values == std::vector<int>{10, 20}));

    auto empty_result = values.erase(values.begin(), values.begin());
    assert(empty_result == values.begin() && values.size() == 2);
    values.clear();
    assert(values.empty());
    assert(values.erase(values.begin(), values.end()) == values.end());
}

void erase_loop() {
    for (const auto& input : {std::vector<int>{}, std::vector<int>{2, 4},
                              std::vector<int>{1, 3}, std::vector<int>{1, 2, 4, 3}}) {
        auto values = input;
        for (auto it = values.begin(); it != values.end();) {
            if (*it % 2 == 0) {
                it = values.erase(it);
            } else {
                ++it;
            }
        }
        std::vector<int> expected;
        for (int value : input) {
            if (value % 2 != 0) expected.push_back(value);
        }
        assert(values == expected);
    }
}

void append_original_elements() {
    std::vector<int> values{1, 2, 3};
    const auto original_size = values.size();
    for (std::size_t i = 0; i < original_size; ++i) {
        const int doubled = values[i] * 2;
        values.push_back(doubled);
    }
    assert((values == std::vector<int>{1, 2, 3, 2, 4, 6}));
}

struct Item {
    int value;
    explicit Item(int input) : value(input) {
        if (input == 99) throw std::runtime_error("injected construction failure");
    }
};

void exception_no_effects() {
    std::vector<Item> values;
    values.reserve(4);
    values.emplace_back(7);
    const auto old_capacity = values.capacity();
    auto first = values.begin();
    const auto old_end = values.end();
    bool caught = false;
    try {
        values.emplace_back(99);
    } catch (const std::runtime_error&) {
        caught = true;
    }
    assert(caught && values.size() == 1 && values.capacity() == old_capacity);
    assert(first == values.begin() && first->value == 7 && old_end == values.end());

    std::vector<int> ints{3};
    if (ints.max_size() < std::numeric_limits<std::size_t>::max()) {
        const auto before = ints.capacity();
        caught = false;
        try {
            ints.reserve(ints.max_size() + 1);
        } catch (const std::length_error&) {
            caught = true;
        }
        assert(caught && ints.size() == 1 && ints.front() == 3);
        assert(ints.capacity() == before);
    }
}

void shrink_request() {
    std::vector<int> values{5, 6, 7};
    values.reserve(32);
    const auto capacity = values.capacity();
    values.shrink_to_fit();
    assert(values.capacity() >= values.size() && values.capacity() <= capacity);
    assert((values == std::vector<int>{5, 6, 7}));
    // Reacquire all handles; the request is allowed to keep the allocation.
    assert(*values.begin() == 5);

    values.clear();
    values.shrink_to_fit();
    assert(values.empty());
    assert(values.begin() == values.end());
}

} // namespace

int main() {
    reserve_and_append();
    forced_reallocation();
    resize_boundaries();
    insert_and_erase();
    erase_loop();
    append_original_elements();
    exception_no_effects();
    shrink_request();
    std::cout << "vector boundary checks passed\n";
}
~~~~

### 面试问答

#### vector 的 size 和 capacity 分别允许你做什么？

size 是现有元素数，合法元素下标小于 size。capacity 是不重新分配时能容纳的元素数。reserve 只预留容量，不增加元素；即使 capacity 大于 0，对空 vector 使用 v[0] 仍违反访问前提。

#### 一次成功的重新分配会使哪些 vector 句柄失效？

指向旧元素的引用、指针和迭代器全部失效，旧 end() 也失效。vector 对象自身的地址可以不变；受影响的是它所管理的元素存储。后续访问必须从容器重新取得句柄。

#### push_back 没有扩容，旧 end() 还能用于循环条件吗？

不能。成功追加会使旧 end() 失效，即使已有元素的引用和迭代器仍然有效。循环若需要当前边界应重新获取 end()，并另行保证当前迭代器没有被扩容失效。

#### 未扩容时在中间插入一个元素，哪些旧迭代器还能使用？

插入位置之前的迭代器、引用和指针保持有效；插入位置及其后的句柄和旧 end() 失效。应使用 insert 返回的迭代器访问新元素，不能继续把原位置当作旧元素的稳定身份。

#### resize 缩小和 reserve 较小数值的效果一样吗？

不一样。resize 缩小会销毁尾部元素并改变 size，保留前缀的句柄仍有效，容量不缩小。reserve 的参数不超过 capacity 时不重新分配，也不改变 size，已有句柄和 end() 保持有效。

#### shrink_to_fit 之后可以断言 capacity 等于 size 吗？

不能。shrink_to_fit 是非强制请求，实现可以保留原容量。发生重新分配时所有旧元素句柄及 end() 失效；没有重新分配时保持有效。通用调用代码可以统一重新取得句柄。

#### 为什么删除循环应写 it = v.erase(it)，而不能删除后继续 ++it？

erase 使删除点及其后的迭代器失效，原 it 不能继续递增。返回值指向删除后接续的元素，删除尾元素时返回新的 end()。只有本轮未删除时才递增，否则会跳过连续待删除元素。

#### 预留足够容量后，为什么仍不能在 range-for 中持续 push_back？

range-for 在进入循环前保存 begin 和 end。即使预留容量使元素句柄不因追加而失效，第一次成功追加仍使保存的 end 失效，后续循环比较没有保证。可保存原始 size，用下标读取并在追加前复制所需值。

#### 保存元素下标是否能解决 vector 的所有失效问题？

下标能在纯扩容后重新定位同一序号的元素，前提是元素顺序未改变且下标仍在范围内。中间插入、删除和排序会改变下标对应的业务对象；需要长期标识时，应使用独立 ID 并维护 ID 到当前位置的映射。

#### vector<T> 扩容抛出异常时，能一概认为原内容未改变吗？

不能。reserve 对不可复制插入且移动构造可能抛出的 T 存在例外，不能承诺失败后原内容未变。尾部单元素插入在 T 可复制插入或可无异常移动构造时提供无影响保证；其他插入路径要核对元素操作和迭代器异常。

#### span 指向 vector 前缀时，一次不扩容的尾部追加会怎样？

原前缀元素仍有效，span 保存的长度不会随 vector 增长，因此仍只覆盖创建时的范围。之后若 vector 扩容、销毁所覆盖元素或结束生命周期，span 不会阻止失效，也不会自动更新指针与范围。

#### 为什么每次追加前都 reserve(size() + 1) 可能使总成本变差？

这种调用可能迫使容量按很小的增量增长；若每次只预留请求数量，第 k 次扩容要搬移 k 个元素，N 次追加总搬移为二次量级。标准没有固定增长倍数保证，应按已知批量预留或让容器管理追加增长。

#### 行情批处理返回 span 后，下一批还要复用 vector，接口应约定什么？

约定 span 只在当前批次处理窗口内有效，消费者完成后才能清空或改写对应元素。异步消费者应获得拥有型批次或受控的缓冲区租约。容量预留只处理扩容，不能阻止复用覆盖、并发访问和生命周期结束。

#### 如何比较预分配 vector 与自然增长的延迟，避免平均值掩盖扩容？

保持输入、元素类型、分配器和批量分布相同，记录每次追加延迟及容量变化，分别查看扩容与非扩容样本，再报告整体分位数。预分配成本和内存峰值单独记录；计时本身的开销也应校准，不能由摊还复杂度推出单次上界。

#### 订单对象需要稳定地址，vector<unique_ptr<Order>> 有哪些收益和代价？

vector 重新分配会移动 unique_ptr，通常不移动它们拥有的 Order，因此仍存活的订单对象地址可保持稳定。代价是对象分配、额外间接访问及局部性变化。删除拥有者仍销毁订单，指向 unique_ptr 槽位的句柄也仍受 vector 失效规则约束。

#### 热路径预留固定容量后，超出批次上限应怎样处理？

先区分容量提示与业务上限：reserve 不会禁止继续增长。业务需在追加前检查上限，明确拒绝、拆批或转移到有界队列的策略，并记录溢出。若属于行情处理，不能静默丢事件后继续宣称订单簿有效。

#### ASan 没有报告，是否足以确认未扩容 insert 后保存的迭代器有效？

不够。原存储仍可能可访问，ASan 未必识别这种逻辑失效；测试恰好读到某个值也不建立标准保证。应按操作、位置及重新分配条件审查句柄，辅以标准库调试迭代器，并让测试只访问规则保证有效的对象。

#### 批量删除一半元素时，怎样在 vector 上保留顺序并控制搬移成本？

逐次 erase 会反复移动后缀，最坏达到二次量级。C++20 std::erase_if 可一次压紧保留元素再删除尾部，整体线性并保持保留元素的相对顺序。删除前取得的业务位置仍需更新，谓词不应在执行中修改同一 vector。

## 虚函数与去虚拟化：从对象语义到调用指令

### 专题说明

#### 30 秒面试回答

虚函数通过对象的动态类型选择最终覆盖函数，`override` 检查覆盖意图，`final` 限制继续派生或覆盖。vptr/vtable 是具体 ABI 的实现方式，C++ 不规定其固定内存布局。编译器若能确定调用目标，可以去虚拟化，随后还可能内联；`final` 只提供类型信息，不保证内联，也不消除构造析构期的特殊分派规则。

#### 核心概念

静态类型来自表达式声明，例如 `const Value&`；动态类型描述引用所指完整对象的类型，例如 `Fixed`。正常生命周期内，通过该基类引用发起虚调用会到达相应的最终覆盖函数。派生覆盖即使省略 `virtual`，仍然是虚函数，规则见 C++20 虚函数。

| 写法或术语     | 保证或含义                                 | 不应据此推断                     |
| -------------- | ------------------------------------------ | -------------------------------- |
| `override`     | 声明确实覆盖基类虚函数，否则编译失败       | 运行时额外检查一次覆盖关系       |
| 虚函数 `final` | 后续派生类不能再覆盖该函数                 | 类本身不能继续派生               |
| 类 `final`     | 该类不能再作为基类                         | 所有基类引用都必定指向该类       |
| 去虚拟化       | 优化器确定直接目标，或建立带检查的直接路径 | 一定把函数体内联                 |
| 内联           | 调用处纳入被调用代码，可能继续简化         | 所有标为 inline 的函数都必须展开 |

类 `final` 的限制见 class.pre。`override` 对签名失配很有用：基类的 `value() const` 与派生类的 `value()` 不形成同一个覆盖关系。参数列表、cv 和引用限定都应核对；符合条件的协变返回类型另有规则。

#### 原理深入

##### 先确定语言要求调用谁

示例 `Value` 有纯虚 `value()`，`Fixed` 与 `Flexible` 都提供实现。`dispatch_unknown(const Value&)` 必须对两种对象都返回各自字段。编译器可以改变调用方式，但必须保留这些结果。

显式限定的 `object->LifecycleBase::kind()` 指定基类实现，抑制这次调用的虚分派，因此得到 1。对象没有被切片。普通 `object->kind()` 则得到派生实现的 2。去虚拟化是在不改变原调用语义的前提下优化，不能把源代码加上基类限定后得到的行为变化称为等价优化。

##### 构造与析构遵循当前阶段

基类构造函数调用正在构造对象的虚函数时，选择基类阶段的最终覆盖函数。到了派生构造函数体，才使用派生阶段的覆盖；析构按相反方向经历这些阶段。示例记录 `101, 202, 302, 401`：百位表示基类构造、派生构造、派生析构和基类析构，末位是本次 `kind()` 的结果。依据见 construction and destruction。

这套规则同样约束构造或析构函数间接发起的调用，不能通过多绕一层 helper 调到尚未就绪的派生实现。从构造或析构函数直接或间接对该对象发起虚调用，若落到纯虚函数则行为未定义。纯虚函数可以有类外定义，对该定义进行显式限定调用是另一种情况：限定调用抑制虚分派。本例的生命周期类提供了普通虚函数定义，没有执行纯虚调用。相关限制见 abstract classes。

本例由 `unique_ptr<LifecycleBase>` 的默认删除器释放实际的派生对象，因此基类提供虚析构。普通单对象 delete 在静态类型与动态类型不同时，需要满足相应的基类与虚析构要求；不满足时是 UB，不能只解释为“少执行一个析构”。C++20 的 destroying delete 有专门条件，本文不使用这一机制。见 delete 表达式。

##### 再判断优化器知道多少

`dispatch_final(const Fixed&)` 的参数类型已经是 `final` 类，调用目标受到限制；`dispatch_known_local()` 自己构造一个 `Flexible`，即使类未标 `final`，局部对象的实际类型仍然已知。相反，任意 `Value&` 可以指向不同派生对象，知道其中某个类是 `final` 不能直接确定它的目标。

目标已知也不要求编译器内联。它可以保留一个直接 `call`，也可以把字段读取融入调用者。如果对象内容和调用结果进一步可推断，整条路径还可能被折叠成常量。判断时应检查对应函数的生成代码，而不只查有没有 `call` 字样，尾调用常表现为 `jmp`。

#### 数据结构/系统内部实现

以下布局说明限定于 Itanium C++ ABI 及本例 Linux x86-64 GCC 实验。GCC 文档介绍了其 C++ ABI 背景；这不表示 x86-64 使用 Itanium 处理器的指令或函数描述符格式。

对象或多态基类子对象中的 vptr 指向虚表的 address point，未必是虚表符号的起点。该地址点之前可有 offset-to-top 与 typeinfo 等元数据；函数项可以指向实际实现，也可以指向调整入口。含虚继承时还会涉及其他偏移信息。具体布局见 ABI §2.5。

`Combined` 同时有 `Value` 和 `Label` 基类。经 `Label&` 调用时，调用者传入的是该基类子对象地址；调整入口（thunk）负责让实现按正确的 `this` 访问 `Combined` 成员。调整可以被优化进函数体，不能要求每个 thunk 都是一条减法加跳转。多入口机制见 ABI §3.2 和 实现示例。

本例的 `-O0` 汇编在 `Combined` 虚表组中显示一个主表部分和一个 `Label` 对应的次表部分，后者带有 `-8` 的 offset-to-top，并引用 `label()` 的调整入口。`Fixed` 的虚表还显示成对的析构入口：完整对象析构入口与负责释放存储的 deleting destructor。这些是本次编译产物中的 ABI 证据，不是应用代码可随意访问的 C++ 数据成员。

程序通过合法基类转换和 `dynamic_cast` 检查对象身份；`dynamic_cast<const void*>` 可从多态子对象指针得到完整对象地址，转换规则见 expr.dynamic.cast。示例没有把对象首地址转成任意指针类型来读取 vptr，也没有按猜测槽位调用函数。分析布局使用编译器输出，不依赖越过对象模型的访问。

#### C++ runnable demo

程序检查未知基类引用、`final` 参数和局部完整对象的调用结果，用双基类对象检查次基类分派，并通过基类拥有者验证完整析构轨迹。代码是可移植 C++20；后面的汇编与符号命令限定于 Linux GCC/binutils，本机在 WSL 中执行。

```cpp include=examples/vtable-devirtualization.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/vtable-devirtualization.cpp -o /tmp/vtable-demo
/tmp/vtable-demo
g++ -std=c++20 -O0 -Wall -Wextra -Wpedantic -Werror -S -masm=intel examples/vtable-devirtualization.cpp -o /tmp/vtable-O0.s
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror -S -masm=intel examples/vtable-devirtualization.cpp -o /tmp/vtable-O2.s
g++ -std=c++20 -O0 -Wall -Wextra -Wpedantic -Werror examples/vtable-devirtualization.cpp -o /tmp/vtable-O0
nm -C /tmp/vtable-O0
objdump -d -C -Mintel /tmp/vtable-O0
```

正常输出 `dispatch checks passed; lifecycle=101,202,302,401`。断言同时覆盖不同派生对象、正负整数值、成功的完整对象转换和失败返回空指针的类型转换。程序不测量耗时，不在析构完成后访问对象。

以下是 GCC `13.3.0`、目标 `x86_64-linux-gnu`、上述普通优化选项、未启用 LTO 时的实际观察。表中关注相关调用路径，不列栈保护和函数入口等无关指令。

| 函数或入口                 | `-O0`                                  | `-O2`                                              |
| -------------------------- | -------------------------------------- | -------------------------------------------------- |
| `dispatch_unknown`         | 经虚表项取地址，再 `call rdx`          | 读取 vptr 后间接尾跳转                             |
| `dispatch_final`           | 直接调用 `Fixed::value()`              | 读取字段后返回，无函数调用                         |
| `dispatch_known_local`     | 经基类引用间接调用，并执行局部对象析构 | 返回常量 7                                         |
| `dispatch_label`           | 经虚表项间接调用                       | 比较目标与已知 thunk；命中直接读字段，否则间接跳转 |
| `Combined::label` 调整入口 | `sub rdi, 8` 后跳到实现                | 从传入子对象地址的适当偏移读取字段并返回           |

`dispatch_unknown` 的 `-O2` 相关指令如下，Intel 语法中的寄存器约定和 16 字节槽位偏移属于本次目标：

```asm
mov rax, QWORD PTR [rdi]
jmp [QWORD PTR 16[rax]]
```

同一构建的 `dispatch_final` 为 `mov eax, DWORD PTR 8[rdi]` 后 `ret`，`dispatch_known_local` 为 `mov eax, 7` 后 `ret`。`nm -C` 还能看到 `vtable for vtable_demo::Combined` 和 `non-virtual thunk to vtable_demo::Combined::label() const`。这些结果证明本次构建采用了哪些路径，没有证明某条路径在真实负载下快多少。

#### 高频追问

“为什么 `dispatch_label` 还有间接跳转？”这次 GCC 为编译时可见的候选目标建立了带条件的快速路径，未匹配时仍需要保持一般接口行为。本实验没有使用 PGO。其 推测性去虚拟化选项 允许这样的转换。看到回退路径不代表优化完全没有发生；只看快速路径也会漏掉最坏路径。

“LTO 一定能消除跨文件虚调用吗？”LTO 可以让优化器看到更多参与链接的定义和类型流，但外部可访问符号、动态库和运行时扩展会限制可作出的假设。编译和最终链接阶段的选项都应核对，再检查最终产物。本文的单文件实验没有验证跨翻译单元的 LTO 效果。

“多态基类是否一律需要 public virtual 析构？”要看销毁协议。允许使用者通过基类指针 delete 时，通常提供 public virtual 析构；明确禁止这种销毁时可以使用 protected 非虚析构，并通过受控接口管理对象。本例选择前者，使 `unique_ptr<Base>` 的默认删除路径合法。

#### 容易答错的点

- 派生类省略 `virtual` 不会取消对虚函数的覆盖。漏写 `const` 却可能产生另一个函数，`override` 能帮助发现这种错误。
- `final` 不取消已存在的多态语义，也不保证对象没有 vptr 或编译器一定内联。
- vtable 的地址点可以位于整组表项内部。将它当作所有元数据的起点，会错误解释汇编偏移。
- 构造析构期间不应用完整派生对象的分派预期；间接调用 helper 也不能绕过生命周期规则。
- 通过非虚基类析构进行不符合 delete 条件的多态删除是 UB，不能用一次运行没有崩溃证明安全。
- 有效的基类指针转换和 `dynamic_cast` 与手工改写 vptr 是不同操作。后者不属于本例的对象模型或测试范围。

#### 性能分析

本例的 getter 只返回一个字段。生成代码显示未知目标路径需要读取分派信息并间接转移控制，已知目标路径则能进一步简化。实际性能还受对象局部性、目标分布和被调用函数工作量影响；一次表查询的指令数量不能代表端到端延迟。

设计对照实验时，先固定函数工作量、对象数量与存储位置，改变动态目标分布，例如全部同类或交错多类。然后固定分派方式，比较连续存储与分散分配。将所有收益归因于去掉 `virtual`，可能掩盖缓存未命中和指针追踪的变化。按类型批处理还可能改变事件顺序，需要先证明业务允许。

保持编译器、优化参数、链接选项和输入一致，核对最终汇编中的调用路径仍存在，防止已知结果被常量折叠。计时范围应区分纯调用、对象构造与分配、排队和业务处理；报告吞吐及 p50/p99/p99.9，保存原始样本和目标类型分布。短调用容易被计时开销影响，需校准或用有可观察结果的批量测量补充。本文只报告汇编实验，没有性能数字。

静态模板接口可能提供更多内联机会，也可能增加实例化和代码体积；多态接口方便运行时替换实现，但涉及间接访问与生命周期管理。是否采用 LTO、按类型批处理或静态分派，应以实际热路径测量和接口扩展需求决定。

#### Quant/Low-Latency 场景

交易网关可以用虚接口接入不同交易场所的会话实现，策略启动时选择具体对象。如果每个事件都会经过同一实现，目标稳定性与缓存状态可能和随机混合多种实现的微基准不同。先确认分派成本在端到端路径中的占比，再决定是否在批次或连接边界完成一次选择，并在内部使用具体类型处理。

组件构造期间不要把尚未完成初始化的 `this` 提前交给可重入或跨线程回调。应在完整构造后启动和注册；关闭时先停止新回调、等待已有回调退出，再销毁对象。vtable 分派无法替代对象寿命、发布同步或回调排空协议。

运行时插件还要维护 ABI：继承结构、虚函数签名、槽位约定以及对象创建与销毁边界。增加虚函数、调整基类或更换工具链，可能改变旧调用方依赖的布局。接口版本、异常与 RTTI 约定应明确；仅保留相同类名不构成兼容性保证。

#### 相关专题

- 对象生命周期与布局：先判断对象是否处于可访问阶段，再讨论多态调用。
- RAII 与异常安全：多态拥有者如何完成析构和资源清理。
- 模板与 concepts：比较静态接口约束、实例化成本和运行时扩展边界。

#### 分层面试题

L1 先说明 C++ 要求调用哪个实现；L2 对照 ABI 和实际汇编解释目标解析与 this 调整；L3 设计保持业务顺序、对象寿命和可复现测量的接口方案。布局偏移、指令和性能结论都应带上各自的适用条件。

### 配套代码示例

文件：`vtable-devirtualization.cpp`

~~~~cpp
#include <array>
#include <cassert>
#include <cstddef>
#include <iostream>
#include <memory>

namespace vtable_demo {

class Value {
public:
    virtual ~Value() = default;
    virtual int value() const noexcept = 0;
};

class Fixed final : public Value {
public:
    explicit Fixed(int value) noexcept : value_(value) {}
    int value() const noexcept override { return value_; }
private:
    int value_;
};

class Flexible : public Value {
public:
    explicit Flexible(int value) noexcept : value_(value) {}
    int value() const noexcept override { return value_; }
private:
    int value_;
};

// External linkage keeps these independently inspectable in compiler output.
int dispatch_unknown(const Value& object) noexcept { return object.value(); }
int dispatch_final(const Fixed& object) noexcept { return object.value(); }

int dispatch_known_local() noexcept {
    Flexible object{7};
    const Value& base = object;
    return base.value();
}

class Label {
public:
    virtual ~Label() = default;
    virtual int label() const noexcept = 0;
};

class Combined final : public Value, public Label {
public:
    Combined(int value, int label) noexcept : value_(value), label_(label) {}
    int value() const noexcept override { return value_; }
    int label() const noexcept override { return label_; }
private:
    int value_;
    int label_;
};

int dispatch_label(const Label& object) noexcept { return object.label(); }

struct Trace {
    std::array<int, 4> events{};
    std::size_t size = 0;

    void record(int event) noexcept {
        assert(size < events.size());
        events[size++] = event;
    }
};

class LifecycleBase {
public:
    explicit LifecycleBase(Trace& trace) noexcept : trace_(trace) {
        trace_.record(100 + kind());
    }
    virtual ~LifecycleBase() { trace_.record(400 + kind()); }
    virtual int kind() const noexcept { return 1; }
protected:
    Trace& trace_;
};

class LifecycleDerived final : public LifecycleBase {
public:
    explicit LifecycleDerived(Trace& trace) noexcept : LifecycleBase(trace) {
        trace_.record(200 + kind());
    }
    ~LifecycleDerived() override { trace_.record(300 + kind()); }
    int kind() const noexcept override { return 2; }
};

} // namespace vtable_demo

int main() {
    using namespace vtable_demo;
    Fixed fixed{42};
    Flexible flexible{-5};
    assert(dispatch_unknown(fixed) == 42);
    assert(dispatch_unknown(flexible) == -5);
    assert(dispatch_final(fixed) == 42);
    assert(dispatch_known_local() == 7);

    Combined combined{11, 22};
    const Value& value_view = combined;
    const Label& label_view = combined;
    assert(dispatch_unknown(value_view) == 11);
    assert(dispatch_label(label_view) == 22);
    assert(dynamic_cast<const Combined*>(&label_view) == &combined);
    assert(dynamic_cast<const void*>(&label_view) == static_cast<const void*>(&combined));
    assert(dynamic_cast<const Fixed*>(&label_view) == nullptr);

    Trace trace;
    {
        std::unique_ptr<LifecycleBase> object = std::make_unique<LifecycleDerived>(trace);
        assert(object->kind() == 2);
        assert(object->LifecycleBase::kind() == 1);
        assert(trace.size == 2);
        assert(trace.events[0] == 101 && trace.events[1] == 202);
    }
    assert(trace.size == 4);
    assert((trace.events == std::array<int, 4>{101, 202, 302, 401}));
    std::cout << "dispatch checks passed; lifecycle=101,202,302,401\n";
}
~~~~

### 面试问答

#### 通过基类引用调用虚函数，通常由哪个实现处理？

对正常生命周期中的对象，虚调用选择相应基类子对象的最终覆盖函数。派生类覆盖基类虚函数后，即使省略 virtual 仍然是虚函数。显式作用域限定会抑制虚分派，构造析构期间还有当前阶段的分派规则。

#### override 能发现哪类错误，是否负责开启虚分派？

override 要求该声明确实覆盖基类虚函数；遗漏 const、改变参数或引用限定等可能导致编译报错。覆盖关系本身决定它是虚函数，override 用来核查意图，不负责在运行时开启某种开关。

#### 类上的 final 与虚成员函数上的 final 分别限制什么？

类上的 final 禁止继续派生；虚成员函数上的 final 禁止后续覆盖该函数，但类本身仍可被继承。两者都提供编译期限制，不能据此承诺编译器一定内联，也不表示整个类没有虚函数机制。

#### 为什么本例 unique_ptr<LifecycleBase> 需要虚析构函数？

它使用默认删除器通过基类指针执行普通单对象 delete，实际对象是派生类，需要虚析构函数完成正确的派生和基类析构。若这种删除路径没有虚析构且不涉及 C++20 destroying delete 的特殊机制，行为未定义，不能简化为只漏调派生析构。

#### 为什么基类构造函数里调用 kind() 得到基类结果？

对正在构造的对象，构造函数直接或间接发起的虚调用选择该构造阶段所属类的最终覆盖函数，不会分派到尚未进入构造阶段的更派生类。析构有对应规则：进入基类析构阶段后，不再分派到已结束该阶段的派生实现。

#### C++ 标准要求每个多态对象首地址存一个 vptr 吗？

没有这种可移植布局保证。vptr 和 vtable 是具体 ABI 的实现机制；多继承可以涉及多个多态基类子对象和相应分派信息。应通过编译器布局或汇编核查具体目标，不能把本机偏移写成所有实现的规则。

#### object->LifecycleBase::kind() 为什么返回 1 而不是派生类的 2？

显式作用域限定指定调用基类实现，抑制这次调用的虚分派；对象仍然是同一个派生对象，没有发生切片。这个语义与编译器在保持虚调用结果的前提下去虚拟化不同。

#### Itanium ABI 中的 vtable address point 为什么不等于整张表的起点？

对象中的虚表指针指向 ABI 规定的 address point，表中还可以有位于它之前的 offset-to-top 和 typeinfo 等字段。本例 GCC x86-64 汇编把部分 vptr 设置为对应虚表符号加 16；这是本例布局证据，不能直接推广到任意继承结构和平台。

#### 通过 Combined 的 Label 基类调用 label()，thunk 可能做什么？

调用者持有 Label 子对象地址，而 Combined::label 实现可能按完整 Combined 的 this 访问成员，调整入口可修正 this 再进入实现。本例 O0 thunk 减去 8 字节后跳转；O2 把成员读取合并到调整入口。具体偏移和指令都由该 ABI 布局与优化决定。

#### 去虚拟化和内联之间有什么关系？

去虚拟化在足够信息下把动态目标解析成直接目标，或建立有回退的快速路径。内联则把函数体放进调用者，可能利用已知目标继续优化。直接调用仍可保留为 call；本例 final 路径在 O0 直调，在 O2 才成为字段读取。

#### 某个派生类标记 final，为什么任意 Value& 调用仍可能间接分派？

final 只限制该派生类不能继续被继承。Value& 仍可能绑定到其他派生类对象；如果调用点不知道是哪一种，就不能凭其中一个派生类的 final 唯一确定目标。反过来，局部对象动态类型已知时，即使类未 final 也可去虚拟化。

#### 汇编中既有目标地址比较又有间接跳转，是否说明去虚拟化失败？

不一定，这可能是推测性去虚拟化。编译器为某个已知或可能目标建立直接执行路径，检查不匹配时保留通用间接调用。本例 dispatch_label 在 O2 比较 Combined 的 thunk 地址，命中后直接读成员，未命中则跳转真实目标。

#### 怎样构造虚函数调用性能实验，避免整个循环被优化掉？

让输入和结果可观察，检查最终汇编确认待测路径仍存在，并记录动态类型分布。分别测试单一目标、混合目标与不同对象局部性，保持函数工作量和分配策略一致。计时包含哪些步骤要明确，报告吞吐和延迟分位数，不能把 O0/O2 总耗时差归因于虚调用。

#### 跨翻译单元调用为什么可能在启用 LTO 后改变？

LTO 可以让优化器看到参与链接的更多定义和类型流，提供跨文件内联或去虚拟化机会。但动态库、可外部访问符号及运行时扩展仍限制它能作出的假设。需要检查编译和最终链接选项，以及最终二进制，不能把启用 LTO 等同于已知全程序。

#### 插件暴露 C++ 虚接口时，除了函数名还要维护哪些兼容性条件？

需要维护编译器与 ABI 约定、继承结构、虚函数签名和布局，并约定对象创建与销毁方、异常和 RTTI 边界。插入虚函数或改变基类可能改变旧调用者依赖的槽位和调整规则。应使用接口版本与兼容性测试，不能靠导出同一个类名保证二进制兼容。

#### 遍历 vector<unique_ptr<Base>> 较慢，为什么不能直接归因于虚函数？

每个指针可能指向分散分配的对象，缓存未命中和指针追踪可能占较大成本，动态目标分布也影响间接分支预测。应分别控制存储布局与分派方式，测量后再考虑按类型批处理、连续存储或静态接口，同时保留原有所有权和处理顺序。

#### 交易组件在基类构造期间注册 this 给回调系统，有哪些问题？

派生状态尚未构造完整，同步重入也只能依赖当前构造阶段；若其他线程开始回调，还需考虑发布同步和数据竞争。应在完整构造后通过明确启动步骤注册，关闭时先停止并排空回调，再销毁对象，不能依赖虚表切换解决生命周期。

#### 如何验证一次去虚拟化结论既有证据又不过度推广？

保存源文件、编译器版本、目标平台、选项和对应符号的汇编，区分间接 call/jmp、直接调用、内联和常量折叠。核对所有回退分支及最终链接产物，再用行为断言确认语义。只把结果描述为该构建的观察，不写成 final 或 C++ 标准的指令承诺。

## ABA 与安全回收：比较成功之后，对象还在吗

### 专题说明

#### 30 秒面试回答

ABA 指旧操作看到比较值回到 A，便把中间状态当作没有改变。CAS 只比较当前值，旧 next 或节点身份可能已经失效。版本 tag 能扩大身份比较，却不能让即将解引用的对象继续存活，而且有限 tag 会回绕。安全回收还要证明读者何时不再访问：hazard pointer 保护具体节点并在发布后重读验证，epoch 等待相关读者跨过安全边界。本章用不可变节点和原子 shared_ptr 做可运行的所有权基线，不承诺 lock-free。

#### 核心概念

逻辑状态错误与生命周期错误可能同时出现，也可以分别发生：

| 情形           | 发生了什么                           | 需要检查什么                 |
| -------------- | ------------------------------------ | ---------------------------- |
| 逻辑 ABA       | 值回到 A，但旧操作依赖的关系已经变化 | 旧快照还能否用于提交         |
| 地址复用       | 旧对象存储被用于新对象，地址数值相同 | 对象与所有权身份是否变化     |
| use-after-free | 对象结束生命周期后仍被访问           | 访问者是否仍拥有有效保护     |
| 延迟回收       | 已移除对象暂时保留存储和生命周期     | 何时能够确认所有相关访问结束 |

ABA 不要求释放内存。一个仍存活的节点被弹出、修改 next 后重新压入，就能让旧操作保存的 next 过期。反过来，线程在别人释放节点后读取字段，即使没有发生地址复用，也已经越过对象生命周期边界。

`retire` 表示进入待回收流程；实际销毁和释放要等安全条件满足。把节点从共享根断开不会清除别的线程已经读到的局部指针。原子指针也只保证该指针对象的原子访问，不自动拥有它所指向的节点。

本文采用 C++20。N4861 的原子 shared_ptr 是示例使用的标准接口；hazard pointer 与 epoch 部分介绍算法协议。引用的 P2530R3 是 2023 年面向 C++26 的提案，用来核对保护机制，不能当作 C++20 已有的库接口。

#### 原理深入

##### 有限索引也能复现错误时序

用三个始终存活的数组槽位代表 A、B、C，初始链为 `A -> B -> C`。下表的 T1/T2 是单线程模型中按顺序模拟的两个操作，不包含任何悬空解引用：

| 步骤 | 操作                               | head 与记录                        |
| ---- | ---------------------------------- | ---------------------------------- |
| 1    | T1 读取 head 和 next，暂未 CAS     | 保存 A 与旧 next=B                 |
| 2    | T2 弹出 A，再弹出 B                | head=C，B 已不在逻辑栈中           |
| 3    | T2 把 A 的 next 改为 C，再压入 A   | head=A，但链已变为 A→C             |
| 4    | T1 用 expected=A、desired=B 做 CAS | 比较成功，错误地把 B 重新设为 head |

所有数组访问都合法，错误是成员关系与栈语义被破坏。demo 的原子操作采用默认 `seq_cst`，仍会得到这个结果；原子操作的顺序约束 不会让 CAS 获得历史记录。

##### tag 解决比较信息，回收解决访问资格

把 head 编成 `(slot, generation)`，每次修改一起更新 generation，旧 `(A, 0)` 就不能匹配新的 `(A, 3)`。指针与代数必须作为同一次可比较状态处理；拆成两个互不关联的原子字段，并不自动得到组合快照。

若代数只有 k 位，经过 `2^k` 次相应更新就可能重新出现相同代数。使用 64 位会扩大周期，但在允许读者任意久停顿的模型中，仍不能凭位宽证明永不回绕。demo 故意使用两位 tag，分别检查三次变化被拒绝和四次变化后比较身份再次相同。

即使这次 tag 足够区分身份，线程也可能在 CAS 之前就读取 `p->next`。如果 p 已被释放，后面的 CAS 失败无法撤销那次非法访问。宽 CAS 是否 lock-free 还取决于实现；版本检查、存活保证和进展属性都要分别给出依据。

##### hazard pointer：先保护并验证，再解引用

Michael 的原始论文 将保护者的记录与移除者的退休列表连接起来。以一个始终存活的原子根为例，保护流程可概括为：

```text
读取根中的候选 p
按回收库的协议发布对 p 的保护
重新读取根，验证候选仍可作为本次访问的来源
  验证失败：撤销或更新保护，重试；不解引用旧候选
  验证成功：在保护持续期间访问 p
最后一次访问结束后清除保护
```

第一次读取和保护发布之间存在窗口。重读用于验证这次保护能否建立访问资格；保护者与回收者的同步必须保证：不能一方误以为来源仍可用，另一方又遗漏已经生效的保护而释放对象。P2530R3 的 `try_protect` 描述了设置保护后重新 acquire 读取来源的步骤，但 `reset_protection` 自身也承担回收协议义务，不能将它随意替换成一次 release-store 就声称完成实现。

移除者在节点不再按算法可达、也不再需要自己的访问之后，将其 retire。回收扫描读取保护记录集合，对候选退休对象判断是否仍被保护；仍有保护的对象保留到后续扫描。扫描不是把所有槽位同时拍成一个硬件原子快照，但它与退休、保护期之间必须满足整体顺序要求。只看某一瞬间“槽位等于空”不构成充分证明。

对后继遍历还要另作分析。保护 p 不会自动保护裸指针 `p->next` 所指对象，从已退休 p 继续跟随旧链接尤其需要谨慎。Brown 对回收方案的分析 讨论了这种适用性限制。本文没有实现 hazard 回收器，伪代码也未给出可直接移植的全部屏障、记录注册与退出协议。

##### epoch：用活动区覆盖一组可能访问的节点

经典 EBR 将操作划入活动期。线程进入时公告所参与的代，离开时到达不再保留旧借用的边界；移除的节点按退休代分批保留。只有按照该方案确认相关参与者已经越过安全边界，旧批次才能回收。具体实现可能采用不同的公告、静止位与批次组织，不能只看全局 epoch 数字变大就释放。

这种方法减少了逐节点保护的工作，却把回收进度与参与者状态联系起来。线程若在活动区内阻塞、被长期抢占或停止响应，经典 EBR 可能无法推进回收，其他线程持续移除节点就会增加积压。Brown 的论文还讨论了 DEBRA 等变体；这些方案的容错条件不同，不能把一个变体的保证泛化给所有 epoch 实现。

保护区外仍保存并使用裸指针会破坏 EBR 的前提。用超时强行宣布线程已经退出，也没有证明它恢复后不会继续访问旧节点。工程上可以缩短活动区、避免其中的阻塞 I/O、监控退休字节和最老公告，并在内存压力下采取明确背压。

#### 数据结构/系统内部实现

可运行栈采用 `atomic<shared_ptr<const Node>> head_`。每个节点保存不可变整数和拥有型 `next`，每次 push 都新建节点，不提供把旧节点重新压入的接口。局部 `old` 持有节点所有权后才读取 value/next，成功弹出后只返回一个整数副本。

原子智能指针要求 将相关引用计数增加纳入原子操作；相应减少、销毁和释放可以发生在原子更新之后。因而 atomic load 能取得一份有效所有权，不能模仿成“先读裸指针，再对它的引用计数加一”，后两步之间仍可能发生回收。

原子 shared_ptr 的 CAS 等价判断同时考虑存储指针和所有权：存储指针相同，且共享所有权或两者均为空。普通 `shared_ptr` 的 operator== 只按存储指针比较，不能代替这一规则。demo 用两个不同控制块别名到同一个仍存活的局部整数，验证 get 相同而 CAS 拒绝；该局部整数的寿命由词法作用域保证，两个别名均不负责删除它。

栈的同步与所有权路径如下：

```text
push：取得旧 head 的所有权 → 完成新节点构造 → acq_rel CAS 发布
读者：acquire load 或失败 CAS 取得所有权 → 读取不可变 value/next
pop：acq_rel CAS 把 head 改成 next → 返回整数 → 释放局部所有权
销毁：head、快照、局部引用和前驱 next 的最后一份所有权释放
```

成功 CAS 是相应 push/pop 的提交点；空 pop 在观察到空头时返回。失败 CAS 把当前观察值写回 `old`，使用 acquire 后再读取新候选节点。push 失败时原候选仍不可变，所以丢弃它并为新的 old 构造另一候选，而不修改已经共享的 next。CAS 的失败更新与伪失败规则 需要逐项核对；本例使用 strong，便于确定时序测试不受伪失败干扰。

head 仍可能发生 `A -> 新 B -> A`：B 压入后又被弹出，A 再次成为头。这里 A 始终存活，next 没有改变，旧的弹出 A 操作仍可以合法提交。安全性依赖不可变链接和不重新发布已弹出节点；shared_ptr 控制块比较不能独立修复任意可变节点算法的逻辑 ABA。

`snapshot()` 主要用于教学检查。一个快照持有 head，就会通过拥有型 next 保留整段后继。主栈弹空后，这些节点也未必销毁；释放最后一个快照可能沿链递归析构。本例所有测试的链长上界为 128，不把这一析构方式推广成任意深度的生产栈。

#### C++ runnable demo

程序先用索引模型检查错误逻辑，再验证 tag 与回绕、原子 shared_ptr 的所有权比较。随后测试空栈、LIFO、一次分配器故障注入、延迟销毁及旧快照 CAS 拒绝，最后执行两个阶段的有限并发测试。

```cpp include=examples/aba-reclamation.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror -pthread examples/aba-reclamation.cpp -o /tmp/aba-demo
/tmp/aba-demo
```

示例需要 C++20 原子 shared_ptr 和 jthread 支持，保持断言启用。本次 GCC 13.3/libstdc++ 环境输出：

```text
atomic shared_ptr head lock-free: false
ABA models, ownership, delayed destruction and 128 items: OK
```

第一行是运行时查询，其他实现可以不同。程序不对该布尔值设置断言，也不据此宣称完整 push/pop lock-free。

确定时序测试中，快照 held 保持两个节点存活，主栈依次弹空后检查 live 仍为 2，释放 held 后检查归零。分配器在下一次 allocate 时抛出 `bad_alloc`，检查本次单线程 push 没有修改 head，也没有多出已构造节点；这只覆盖指定分配边界，不是所有环境错误的穷举。随后保留已弹出节点的旧快照，再压入同值的新节点，旧 CAS 必须失败。

并发阶段先由四个生产者各压入 32 个唯一整数，全部 join 后，再让四个消费者弹空。每个值的原子计数必须恰为 1，所有线程退出后 created 与 destroyed 相等、live 为零。它没有覆盖 push/pop 同时发生的全部交错，也没有用一次值集合检查冒充线性化证明。

工作线程捕获分配等异常写入各自的异常槽，join 后由主线程重抛。线程容器使用 jthread 的析构 join，若中途创建线程失败，已启动线程也先退出，随后才销毁栈与其引用数据。线程不响应停止请求；这里每个任务的输入有限，join 仍依赖线程获得调度和底层操作能够完成。

可使用 ASan/UBSan 检查有限正常执行中的内存问题。本章不运行悬空访问，也没有实现 hazard/epoch 回收器；sanitizer 无报告不能证明回收算法、进展保证或所有并发历史正确。

#### 高频追问

##### hazard 槽位保护对象后，还需要原子字段或锁吗？

需要按字段访问方式决定。hazard 保护的是生命周期，多线程修改节点内容仍要满足数据竞争和算法顺序要求。即使节点始终存活，修改 next 后重插也可能使旧操作的逻辑假设失效。本例通过发布后不可变来缩小这些义务。

##### epoch 与 hazard 谁更适合长时间读者？

经典 epoch 活动区中的慢读者可能阻止一批甚至持续增长的退休对象回收。固定数量 hazard 槽位通常能更精确地表明哪些对象仍被直接保护，但还要考虑退休列表、扫描频率与线程退出清理；不能从槽位少推出总内存一定有固定上界。长遍历还会增加保护与重验证成本，应根据结构和负载选择。

##### 为什么不在 CAS 失败后改 candidate 的 next？

有些实现允许在尚未发布的候选上改写 next，但需要证明该候选从未被任何线程看到。本例选择每次重建不可变候选，使共享后禁止修改的约束更容易审查。代价是竞争重试会增加分配和销毁次数，不适合作为低延迟性能实现。

##### 关闭时 head 置空就足够了吗？

置空只移除了根持有的所有权。仍需禁止新访问、等待使用栈对象本身的线程结束，并处理遗留快照或回收域记录。shared_ptr 可以继续保活节点，却不能让已经销毁的 `OwnedStack` 对象继续接受成员调用。hazard/epoch 的域销毁还要满足其线程注册与退休清理协议。

#### 容易答错的点

- 把 CAS 成功解释为“从上次 load 到现在没有变化”。它只比较这次操作看到的值。
- 把所有 A→B→A 都算作算法错误。需要检查旧操作依赖的状态是否已改变；不可变栈中的临时新头可能无害。
- 认为 tag 足以保护解引用。身份验证发生在比较时，对象可能更早已经结束生命周期。
- 认为改成 seq_cst 就不用回收协议。顺序约束不会自动保活节点。
- 在发布 hazard 前读取候选的字段，或验证失败后继续使用旧候选。保护窗口尚未建立，重试不能补救已发生的非法访问。
- 将保护一个节点视为保护所有裸后继。每条访问路径都需要自己的合法性条件。
- 认为 epoch 超时可以直接释放。慢线程恢复后仍可能使用旧指针，超时没有提供退出证明。
- 认为 atomic shared_ptr 一定使用无锁指令。标准允许不同实现，完整路径还含分配、计数和析构。
- 把对象安全存活当作业务状态仍有效。订单或配置版本是否可用于当前请求需要另外判断。

#### 性能分析

本实现的单次 CAS 尝试只读取固定大小的值和指针，但完整操作包含额外工作。push 每次重试都分配一个新候选；若失败 F 次，就会尝试构造 F+1 个候选。pop 的 CAS 重试也没有逐线程固定次数保证，释放最后引用还可能触发后继链销毁。销毁 k 个节点需要 O(k) 次节点析构，本例把链长限定在 128；不能仅凭头部 CAS 把整个 pop 的最坏成本写成 O(1)。

hazard 扫描的成本取决于记录数量和匹配方式。若 H 个保护槽与 R 个退休候选逐对比较，工作量为 O(HR)；用集合组织保护地址可改变匹配成本，同时引入构建集合、存储与分配开销。论文中的摊还保证有批次阈值和参与者模型前提，不能直接等同某个 API 的固定时延。epoch 通常摊薄逐节点保护工作，但需要扫描参与者公告并批量回收，具体成本由方案决定。

测量时同时记录操作吞吐、p50/p99/p99.9、CAS 重试、分配次数、退休字节峰值、最老保护期和每批析构时间。对 epoch 加入活动区内停顿，对 hazard 加入持续保护和扫描负载，对引用计数加入长快照与最后引用释放。固定线程与内存放置，区分算法更新和回收工作的时间；只测平均 CAS 延迟会漏掉引用计数共享写入及批量释放的尾部成本。

本章没有性能实测。生命周期计数和故障注入会增加原子访问，不应拿 demo 的运行耗时比较回收方案优劣。

#### Quant/Low-Latency 场景

行情元数据或风控配置可以用不可变版本向读者发布。原子 shared_ptr 便于明确旧版本何时销毁，但引用计数可能成为多个读线程共同写入的位置。若进一步选择 hazard 或 epoch，应先确认访问路径与保护区长度，再用真实配置更新频率、读者数量和尾延迟目标比较成本。

配置保活不等于配置仍有效。请求使用哪个版本、紧急撤销从哪一条消息开始生效，以及旧请求是否允许完成，都需要业务规则。回收协议只回答旧对象是否还可能被访问，不能代替版本和授权判断。

活动 epoch 内不应无约束地等待网络、日志或外部回调，否则一个慢路径可能让退休内存持续增加。监控要包含最老活动者和待回收字节，在预算接近上限时减少更新、施加背压或进入明确恢复流程。不能因为内存压力就直接释放仍可能被策略线程访问的节点。

订单池或空闲链表的槽位复用也会遇到身份问题。为句柄加入 generation 有助于拒绝过期槽位，但仍需证明访问期间对象不会被销毁或重建；读 generation 后就去访问普通字段，中间仍可能存在复用窗口。固定容量和单线程所有权如果符合架构，通常更容易给出清楚的生命周期边界。

#### 相关专题

- C++ 内存模型：建立发布、读取和 CAS 失败更新所需的同步关系。
- shared_mutex：用锁保护读者与更新者时，同样需要安排解锁后的借用寿命。
- 对象生命周期与布局：区分存储地址、对象生命周期和重建后的访问资格。
- RAII 与异常安全：分析候选构造失败、线程退出与资源清理顺序。
- CPU cache / false sharing：继续评估保护记录和引用计数上的共享写入。

#### 分层面试题

L1 区分比较值、对象身份和生命周期；L2 沿保护、验证、移除和回收顺序检查每次访问；L3 再加入停顿、异常、关闭与内存预算。说明回收方案时，给出读者最后可能访问旧对象的位置，以及回收者凭什么确认已经越过该位置。

### 配套代码示例

文件：`aba-reclamation.cpp`

~~~~cpp
#include <array>
#include <atomic>
#include <cassert>
#include <cstddef>
#include <cstdint>
#include <exception>
#include <iostream>
#include <memory>
#include <new>
#include <optional>
#include <thread>
#include <utility>
#include <vector>

// All slots stay alive. Only the logical stack membership becomes incorrect.
void check_index_aba() {
    std::array<int, 3> next{1, 2, -1};  // A -> B -> C
    std::array<bool, 3> member{true, true, true};
    std::atomic<int> head{0};
    int expected = head.load();
    const int stale_next = next[static_cast<std::size_t>(expected)];

    head.store(1);  // Another logical operation removes A.
    member[0] = false;
    head.store(2);  // It then removes B.
    member[1] = false;
    next[0] = 2;
    member[0] = true;
    head.store(0);  // A is reinserted, now followed by C.

    const bool accepted = head.compare_exchange_strong(expected, stale_next);
    assert(accepted);
    assert(head.load() == 1 && !member[1]);  // Resurrected the removed B.
}

constexpr std::uint32_t tagged(unsigned index, unsigned generation) {
    return static_cast<std::uint32_t>((generation & 3U) * 256U + index);
}

void check_tag_and_wrap() {
    std::atomic<std::uint32_t> head{tagged(0, 0)};
    auto expected = head.load();
    head.store(tagged(1, 1));
    head.store(tagged(2, 2));
    head.store(tagged(0, 3));
    assert(!head.compare_exchange_strong(expected, tagged(1, 1)));

    // Independent two-bit counter model: four changes alias the old identity.
    head.store(tagged(0, 0));
    expected = head.load();
    head.store(tagged(1, 1));
    head.store(tagged(2, 2));
    head.store(tagged(1, 3));
    head.store(tagged(0, 0));
    assert(head.compare_exchange_strong(expected, tagged(2, 1)));
}

void check_ownership_comparison() {
    int payload = 7;  // Outlives every alias below; no alias deletes this int.
    auto owner_a = std::make_shared<int>(1);
    auto owner_b = std::make_shared<int>(2);
    std::shared_ptr<int> a(owner_a, &payload);
    std::shared_ptr<int> b(owner_b, &payload);
    assert(a.get() == b.get());
    assert(a.owner_before(b) || b.owner_before(a));
    std::atomic<std::shared_ptr<int>> current{a};
    auto expected = b;
    assert(!current.compare_exchange_strong(expected, std::shared_ptr<int>{}));
    assert(!expected.owner_before(a) && !a.owner_before(expected));
    assert(current.load().get() == &payload);
}

struct AllocationFault {
    static inline std::atomic<bool> fail_next{false};
};

template <class T>
struct TestAllocator {
    using value_type = T;
    TestAllocator() noexcept = default;
    template <class U>
    TestAllocator(const TestAllocator<U>&) noexcept {}

    T* allocate(std::size_t count) {
        if (AllocationFault::fail_next.exchange(false, std::memory_order_relaxed)) {
            throw std::bad_alloc{};
        }
        return std::allocator<T>{}.allocate(count);
    }

    void deallocate(T* pointer, std::size_t count) noexcept {
        std::allocator<T>{}.deallocate(pointer, count);
    }

    template <class U>
    bool operator==(const TestAllocator<U>&) const noexcept {
        return true;
    }
};

struct Node {
    using Ptr = std::shared_ptr<const Node>;
    const int value;
    const Ptr next;
    static inline std::atomic<std::size_t> created{0};
    static inline std::atomic<std::size_t> destroyed{0};
    static inline std::atomic<std::size_t> live{0};

    Node(int item, Ptr tail) noexcept : value(item), next(std::move(tail)) {
        created.fetch_add(1, std::memory_order_relaxed);
        live.fetch_add(1, std::memory_order_relaxed);
    }
    ~Node() {
        destroyed.fetch_add(1, std::memory_order_relaxed);
        live.fetch_sub(1, std::memory_order_relaxed);
    }
};

struct StackTestAccess;

// Ownership baseline, not a lock-free or allocation-free implementation.
class OwnedStack {
public:
    OwnedStack() = default;
    OwnedStack(const OwnedStack&) = delete;
    OwnedStack& operator=(const OwnedStack&) = delete;
    OwnedStack(OwnedStack&&) = delete;
    OwnedStack& operator=(OwnedStack&&) = delete;

    void push(int value) {
        auto old = head_.load(std::memory_order_acquire);
        for (;;) {
            Node::Ptr candidate =
                std::allocate_shared<Node>(TestAllocator<Node>{}, value, old);
            if (head_.compare_exchange_strong(old, candidate,
                                             std::memory_order_acq_rel,
                                             std::memory_order_acquire)) {
                return;
            }
            // old owns the latest observed head. Build a fresh immutable node.
        }
    }

    std::optional<int> pop() noexcept {
        auto old = head_.load(std::memory_order_acquire);
        while (old) {
            const auto next = old->next;  // old keeps the node alive here.
            const int value = old->value;
            if (head_.compare_exchange_strong(old, next,
                                             std::memory_order_acq_rel,
                                             std::memory_order_acquire)) {
                return value;
            }
        }
        return std::nullopt;
    }

    Node::Ptr snapshot() const noexcept {
        return head_.load(std::memory_order_acquire);
    }

    bool head_is_lock_free() const noexcept { return head_.is_lock_free(); }

private:
    std::atomic<Node::Ptr> head_{};
    friend struct StackTestAccess;
};

struct StackTestAccess {
    static bool stale_pop(OwnedStack& stack, Node::Ptr expected) noexcept {
        assert(expected);
        const auto next = expected->next;
        return stack.head_.compare_exchange_strong(expected, next,
                                                  std::memory_order_acq_rel,
                                                  std::memory_order_acquire);
    }
};

void assert_all_reclaimed() {
    assert(Node::live.load() == 0);
    assert(Node::created.load() == Node::destroyed.load());
}

void check_lifetime_and_failure() {
    assert_all_reclaimed();
    OwnedStack stack;
    assert(!stack.pop());
    stack.push(10);
    stack.push(20);
    auto held = stack.snapshot();
    assert(Node::live.load() == 2);

    AllocationFault::fail_next.store(true);
    bool caught = false;
    try {
        stack.push(30);
    } catch (const std::bad_alloc&) {
        caught = true;
    }
    assert(caught && !AllocationFault::fail_next.load());
    assert(stack.snapshot() == held && Node::live.load() == 2);

    assert(stack.pop() == 20);
    assert(stack.pop() == 10);
    assert(!stack.pop());
    assert(Node::live.load() == 2);  // held still owns the entire old suffix.
    held.reset();
    assert_all_reclaimed();

    stack.push(7);
    held = stack.snapshot();
    assert(stack.pop() == 7);
    stack.push(7);  // Same value, freshly allocated node and ownership.
    assert(held.get() != stack.snapshot().get());
    assert(!StackTestAccess::stale_pop(stack, held));
    assert(stack.pop() == 7 && !stack.pop());
    assert(Node::live.load() == 1);
    held.reset();
    assert_all_reclaimed();
}

void check_bounded_concurrency() {
    constexpr std::size_t workers = 4;
    constexpr int per_worker = 32;
    constexpr std::size_t total = workers * per_worker;
    OwnedStack stack;
    std::array<std::exception_ptr, workers> failures{};
    {
        std::vector<std::jthread> threads;
        threads.reserve(workers);
        for (std::size_t id = 0; id < workers; ++id) {
            threads.emplace_back([&, id] {
                try {
                    for (int i = 0; i < per_worker; ++i) {
                        stack.push(static_cast<int>(id) * per_worker + i);
                    }
                } catch (...) {
                    failures[id] = std::current_exception();
                }
            });
        }
    }  // Every started jthread joins, including during stack unwinding.
    for (const auto& failure : failures) {
        if (failure) {
            std::rethrow_exception(failure);
        }
    }
    assert(Node::live.load() == total);

    std::array<std::atomic<unsigned>, total> seen{};
    {
        std::vector<std::jthread> threads;
        threads.reserve(workers);
        for (std::size_t id = 0; id < workers; ++id) {
            threads.emplace_back([&] {
                while (const auto value = stack.pop()) {
                    assert(*value >= 0 && static_cast<std::size_t>(*value) < total);
                    seen[static_cast<std::size_t>(*value)].fetch_add(
                        1, std::memory_order_relaxed);
                }
            });
        }
    }
    for (const auto& count : seen) {
        assert(count.load() == 1);
    }
    assert(!stack.pop());
    assert_all_reclaimed();
    std::cout << "atomic shared_ptr head lock-free: " << std::boolalpha
              << stack.head_is_lock_free() << '\n';
}

int main() {
    try {
        check_index_aba();
        check_tag_and_wrap();
        check_ownership_comparison();
        check_lifetime_and_failure();
        check_bounded_concurrency();
        assert_all_reclaimed();
        std::cout << "ABA models, ownership, delayed destruction and 128 items: OK\n";
    } catch (const std::exception& error) {
        std::cerr << "test failed: " << error.what() << '\n';
        return 1;
    }
}
~~~~

### 面试问答

#### CAS 成功为什么不能证明共享状态从未改变？

CAS 检查当前比较值是否等于 expected，不记录中间历史。状态可能从 A 变成 B 再回到 A，旧 CAS 仍成功；若操作依赖的 next、成员身份等已经变化，旧假设就可能失效。是否有害要看算法的不变量，不能见到数值返回就认定错误。

#### 逻辑 ABA 与 use-after-free 是否是同一个问题？

不是同一个条件。节点始终存活但被移除、改链后重插，也能让旧 next 失效，形成逻辑 ABA；对象被释放后继续解引用则是生命周期错误，即使地址从未回到旧值也会发生。安全回收和状态一致性都需要独立检查。

#### retire 一个节点与立即 delete 它有什么区别？

retire 表示节点已按算法移除并进入待回收流程，其他线程仍可能保留早先取得的访问资格。只有回收协议确认这些访问不再发生时才可结束对象生命周期并释放存储。把链表断开只改变可达关系，不会自动清除读者的局部指针。

#### 给指针加版本 tag 后为什么仍不能直接读 p->next？

tag 扩大 CAS 比较的身份信息，却没有保持 p 所指对象存活。读 next 可能发生在检测 tag 变化之前，因此仍需安全回收或拥有关系。有限位宽的 tag 还会回绕，必须说明复用次数和读者停顿假设，不能将版本号视为永久唯一身份。

#### hazard pointer 槽位向回收者表达什么？

槽位表达某线程正在保护一个可能被移除的对象。保护者按协议发布并验证来源后才能解引用，并持续保留保护到最后一次访问；回收者对已 retire 对象扫描保护记录，暂缓回收仍被保护的对象。槽位不是修改对象字段的互斥锁。

#### epoch 回收中的静止状态需要满足什么条件？

对所用回收域而言，线程已不再保留接下来会访问的旧节点借用。经典 EBR 常把一次结构操作之间作为静止边界；若把裸指针保存到操作外继续用，就破坏这个前提。线程暂时没被调度不等于主动到达静止状态。

#### 把裸指针头部的原子操作都改成 seq_cst 能消除 ABA 吗？

不能，顺序一致性不会记录一个值离开又返回的完整历史，也不会延长被指对象的生命周期。demo 的整数索引操作本身就是 seq_cst，旧 CAS 仍会接受重新出现的 A 并写入过期 next。必须修复状态协议和回收条件。

#### hazard 发布后为什么还要重新读取共享来源？

第一次读取与发布保护之间，对象可能已经被移除。重新读取并验证来源是为确认这次保护仍能建立合法访问资格；验证失败就不能解引用旧候选。发布、验证和回收扫描的同步必须配套，随手各放一次 release/acquire 并不能保证双方一定观察到彼此。

#### 保护了链表节点 p，就能任意解引用 p->next 指向的节点吗？

不能从一个保护直接推出后继也被保护。必须按结构的遍历协议取得并验证后继的保护，必要时保持前驱保护和重新检查可达关系。尤其从已移除节点继续跟随旧链接时，简单重复发布地址可能太晚；不能把 root 保护的步骤机械套到任意指针链。

#### 为什么 epoch 数字加一不代表现在就能释放全部旧节点？

需要按回收协议确认所有可能持有旧借用的参与者已越过相应安全边界。全局计数器改变本身没有证明这一点；经典分代方案结合线程公告和待回收批次判断哪些代已安全。不能用墙上时间超时替代读者退出的证据。

#### atomic<shared_ptr<T>> 的 CAS 只比较 get() 吗？

C++20 规定等价需要存储指针相同，并且共享所有权或两者均为空。相同 get() 但来自不同控制块的非空 shared_ptr 不等价；demo 用生命周期安全的别名指针验证这一点。普通 shared_ptr 的指针相等判断不能替代这套 CAS 比较语义。

#### 不可变共享节点栈的 head 从 A 变到新 B 再回 A，旧 CAS 一定错误吗？

本例中可以无害：A 一直由所有权保持存活，A 的 value 和 next 不变，新 B 弹出后旧的弹出 A 操作仍可按同一 next 提交。实现禁止把已弹出的 A 改链重插。共享所有权本身不能为任意可变节点算法排除逻辑 ABA。

#### 有线程可能长时间阻塞时，选择 epoch 回收要考虑什么？

先检查阻塞是否发生在保留旧借用的活动区内。经典 EBR 的慢参与者可能阻止安全代推进，让退休内存持续积压。需要缩短保护区、把 I/O 移出去、监控最老活动代与退休字节，并设置背压或改用适合的方案；不能超时后擅自把线程当作退出。

#### 本例保留一个 head 快照，为什么可能保留整条旧链？

节点的 next 也是拥有型 shared_ptr，所以旧 head 会传递拥有其后继。主栈已经弹空，快照仍可能让整段节点保持存活；最后释放快照会沿拥有链触发销毁。demo 把链长限制到 128，生产结构还需控制快照寿命、积压和递归析构深度。

#### push 分配失败或创建工作线程失败时，示例怎样保持生命周期正确？

push 先构造新候选再 CAS，分配失败时该调用尚未发布新头；并发调用仍可能改变栈，所以只能承诺本调用未提交。工作线程捕获异常交给主线程，jthread 作用域退出会 join 已启动线程，栈随后才销毁。关闭时禁止新访问并等现有访问者结束仍是调用者责任。

#### 128 个值各弹出一次且 sanitizer 无报告，证明了哪些内容？

证明此次有限执行通过了值集合、重复计数及最终回收检查，并未证明所有交错或线性化。测试先完成并发生产再并发消费，没有覆盖 push/pop 混合的全部历史。还应根据目标接口构造历史检查、停顿注入和独立模型，内存序与生命周期仍需论证。

#### 代码没有显式 mutex，为什么仍不能称为 lock-free 栈？

atomic shared_ptr 是否 lock-free 由实现决定，本机报告 false；引用计数、分配、释放和递归销毁也属于完整操作路径。即使某个 CAS 指令无锁，重试次数和线程调度仍没有逐操作固定上界。需要分别说明数据结构进展、回收进展和实际延迟。

#### 风控配置快照被安全保活后，能否直接视为当前有效配置？

保活只保证对象可访问，不保证它仍是业务当前版本。风控路径还需规定请求采用哪个配置版本、撤销何时生效，以及旧版本持有多久。安全回收要与这些规则配合；因为内存积压而强制释放读者仍会访问的配置，会破坏生命周期。

## C++ memory model：从 happens-before 到 SPSC

### 专题说明

#### 30 秒面试回答

C++ memory model 规定线程间的顺序与数据竞争。原子性只保护原子对象；发布非原子数据需要正确的同步。消费者通过 acquire 观察生产者的 release 发布后，才能安全读取。SPSC 还须反向同步槽位复用。正确性靠 happens-before 证明，不能靠“x86 上跑过”。

#### 核心概念

| 关系 / 属性        | 解决什么                 | 不能推出什么                 |
| ------------------ | ------------------------ | ---------------------------- |
| sequenced-before   | 同一线程内的求值顺序关系 | 不是所有机器指令都按源码执行 |
| synchronizes-with  | 特定同步操作连接线程     | 任意 acquire 都不会凭空同步  |
| happens-before     | 推导跨线程访问的偏序     | 不代表墙上时钟先后           |
| modification order | 每个原子对象的修改顺序   | relaxed 不产生跨对象总序     |
| lock-free          | 系统级进展属性           | 不保证每线程有限步完成       |

本专题代码目标是 C++20，使用稳定的 release/acquire/relaxed 子集。在线 working draft 持续演进，阅读 原子顺序条款 时留意版本，本文不依赖 consume 语义。

#### 原理深入

设 producer 把元素写入槽位，然后 release-store 新 head；consumer acquire-load head 并观察到相应发布后，才读取该槽位。这是第一条链：

```text
producer: write slot → release(head)
                            ↓ reads-from / synchronization
consumer:             acquire(head) → read slot
```

只证明这一条还不够。consumer 读取结束后 release-store tail；producer acquire-load tail，确认槽位可重用后才覆盖。第二条链把旧读取排在新写入之前。没有这个方向的同步，环形缓冲在回绕复用时仍可能形成 data race。

线程自己独占修改的游标可以 relaxed-load。读取另一线程的游标用 acquire，发布自己的游标用 release。读到旧游标可能保守地报满或报空，但不能越过已发布的可用范围。算法还依赖“恰好一个 producer、恰好一个 consumer、不并发 reset”的前提。

#### 数据结构/系统内部实现

用 `Capacity + 1` 个槽位区分满和空：head 等于 tail 是空；head 的下一位置等于 tail 是满，因此对外可用容量是 Capacity。数据数组不是原子数组，正确性来自游标建立的 happens-before。

这里只存 int，避免把 placement new、异常和析构掩盖在模板参数里。泛化到任意 T 时，要明确对象在何时构造、移动、销毁，以及异常会不会破坏游标不变量。缓存行隔离只是布局优化，详见 false sharing。

#### C++ runnable demo

先单线程验证空、满与回绕，再用两个线程传输 100000 个递增值，逐个检查顺序。断言是测试的一部分，运行时不要定义 NDEBUG。

```cpp include=examples/cpp-memory-model.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Werror -pthread examples/cpp-memory-model.cpp -o /tmp/spsc-demo
/tmp/spsc-demo
```

示例输出编译目标上 size_t 原子是否 always lock-free。try_push/try_pop 路径操作数有界，但外层重试和线程调度可能无限等待；不能把整个程序叫作 wait-free。测试和 TSan 都不能替代内存序证明。

#### 高频追问

“为什么 relaxed 计数器有时没问题？”如果只要求每次递增原子、在线程 join 后统计结果，它不需要发布旁边的对象；若用该计数器宣告非原子 payload 可读，则需要额外同步。

“seq_cst 是否一键解决？”它给 seq_cst 操作增加统一排序约束，但错误的对象生命周期、越界和多生产者竞争仍然错误。先证明算法，再选择足够弱的序。

#### 容易答错的点

- volatile 不提供 C++ 线程同步，也不会把复合操作变成原子。
- acquire 不是“刷新所有缓存”；它的作用是语言层顺序保证。
- 两个不同原子对象各自有序，不等于所有线程观察到同一跨对象顺序。
- ABA 与 data race 不同：原子 CAS 可以没有 data race，但仍错误接受被复用的逻辑状态。
- lock-free 不是无锁语法标签，原子实现可能使用库内锁，算法也可能因内存分配而阻塞。

#### 性能分析

从每元素一次发布开始，再尝试批量发布，记录吞吐与排队尾延迟的变化。批量通常减少共享游标流量，却让第一个元素等待整批提交。把生产者和消费者分别绑到同核、同 socket 不同核、跨 NUMA 节点，才能分离调度和一致性通信成本。

不要用示例的 yield 重试成本代表生产系统忙等成本。忙等、pause、退避和休眠在延迟与 CPU 占用之间有不同权衡；必须在真实到达分布下测量。不要把编译器输出相同的两段指令解释为所有架构等价。

#### Quant/Low-Latency 场景

单 feed handler 向单策略线程交付事件适合 SPSC。队列满时必须明确背压：等待、断流恢复或有审计的降级，不能静默丢订单簿增量。多路 feed 接入时，可每路一个 SPSC，由消费端合并；不应把 push 加一个 fetch_add 就宣称 MPSC 正确。

#### 相关专题

- CPU cache / false sharing：正确后再优化共享游标布局。
- shared_mutex：读多写少的另一类所有权设计。
- 后续规划：ABA、hazard pointer、epoch reclamation、MPMC 序号协议。

#### 分层面试题

先写同步链，再给结论；L3 重点是说明前提与失败模式，而不是背诵 memory_order 枚举。

### 配套代码示例

文件：`cpp-memory-model.cpp`

~~~~cpp
#include <array>
#include <atomic>
#include <cassert>
#include <cstddef>
#include <iostream>
#include <thread>

// Educational SPSC: exactly one producer and one consumer, no concurrent reset.
template <std::size_t Capacity> class Spsc {
    static_assert(Capacity > 0);
    static constexpr std::size_t slots = Capacity + 1;
    std::array<int, slots> data_{};
    // 64 is a chosen alignment, not a portable assertion about cache-line size.
    alignas(64) std::atomic<std::size_t> head_{0};
    alignas(64) std::atomic<std::size_t> tail_{0};
public:
    bool push(int value) {
        const auto head = head_.load(std::memory_order_relaxed);
        const auto next = (head + 1) % slots;
        if (next == tail_.load(std::memory_order_acquire)) return false;
        data_[head] = value;
        head_.store(next, std::memory_order_release);
        return true;
    }
    bool pop(int& value) {
        const auto tail = tail_.load(std::memory_order_relaxed);
        if (tail == head_.load(std::memory_order_acquire)) return false;
        value = data_[tail];
        tail_.store((tail + 1) % slots, std::memory_order_release);
        return true;
    }
};
int main() {
    Spsc<2> small;
    int value = -1;
    assert(!small.pop(value));
    assert(small.push(7));
    assert(small.push(8));
    assert(!small.push(9));
    assert(small.pop(value) && value == 7);
    assert(small.push(9)); // wrap-around
    assert(small.pop(value) && value == 8);
    assert(small.pop(value) && value == 9);
    assert(!small.pop(value));
    Spsc<8> queue;
    constexpr int count = 100000;
    std::thread producer([&] {
        for (int i = 0; i < count; ++i) while (!queue.push(i)) std::this_thread::yield();
    });
    std::thread consumer([&] {
        for (int expected = 0; expected < count; ++expected) {
            int received;
            while (!queue.pop(received)) std::this_thread::yield();
            assert(received == expected);
        }
    });
    producer.join();
    consumer.join();
    std::cout << "SPSC: " << count << " ordered values; atomic<size_t> always lock-free="
              << std::atomic<std::size_t>::is_always_lock_free << '\n';
}
~~~~

### 面试问答

#### 什么情况下会构成 C++ data race？

不同线程的潜在并发冲突访问，至少一个写且至少一个非原子，若不存在规定的 happens-before 顺序，就会构成 data race。普通变量上的竞争会导致未定义行为。

#### atomic 能自动保护旁边的 payload 吗？

不能。原子性只覆盖原子对象自身。若把原子标志用作发布协议，需要 release/acquire 等同步并证明消费者观察了对应发布，之后才能访问非原子 payload。

#### volatile 能代替 mutex 或 atomic 吗？

不能。volatile 主要约束特定访问的优化，不提供线程之间的同步或原子读改写。并发共享状态应使用标准原子或锁，并证明生命周期。

#### relaxed 提供哪些保证？

它保留该原子操作的原子性和该对象的 modification order，但不据此建立周围非原子数据的跨线程发布顺序。纯统计计数可能适用。

#### release 与 acquire 何时建立同步？

需要 acquire 观察到对应 release 发布的值，或满足标准规定的 release sequence 条件。仅在两个线程各放一个 release/acquire，并不能自动建立同步。

#### SPSC 中为什么数据数组可以不是 atomic？

生产者写入后发布 head，消费者观察发布后读取；消费者读取后发布 tail，生产者观察回收后复用槽位。双向链将每个槽位的冲突访问排序。

#### 只给 SPSC head 使用 acquire/release 够吗？

不够。tail 同时承担槽位回收协议；生产者覆盖旧槽位必须排在消费者完成旧读取之后。tail 的 release/acquire 为这个方向建立同步。

#### SPSC 为什么多留一个槽位？

这是该实现区分满与空的方式：head==tail 为空，next(head)==tail 为满。内部 N+1 个槽位提供 N 的可用容量；使用计数或序号也能采用别的编码。

#### seq_cst 能修复所有并发错误吗？

不能。它约束相应原子操作的全序，但无法修复多个生产者同时写普通槽位、悬空指针、越界或错误的所有权设计。仍需算法不变量。

#### 测试十亿次无错能证明无 data race 吗？

不能，测试只覆盖有限执行和硬件。需基于语言内存模型证明同步链，TSan 和压力测试作为补充，弱内存架构测试也不能代替证明。

#### SPSC 改成 MPSC 只需 head.fetch_add 吗？

不够。位置预留和数据完成发布是不同阶段；慢生产者可能留下洞，消费者不能读取未完成槽位。需逐槽序号或额外提交协议，并重新证明复用。

#### 如何分析 lock-free 与 wait-free？

lock-free 关注系统中持续有操作完成，wait-free 要求每个操作在有界步骤内完成。还需检查原子实现、分配器、重试环和外层阻塞是否破坏声明。

#### 行情队列满了是否可以覆盖最旧元素？

只有业务允许丢弃且有一致性恢复协议才行。订单簿增量通常不能静默丢失；覆盖也会破坏消费者正在读的槽位所有权，需要新的并发协议。

#### 批量发布 head 会改变什么？

它可摊薄原子写与一致性流量，但增加元素等待批次提交的时间，改变尾延迟和可见性。需记录批量大小、到达率、满队列行为与端到端延迟。

#### 跨 NUMA 节点的 SPSC 为什么可能慢？

共享游标和数据访问可能走远端一致性或内存路径。需测线程放置、内存 first-touch 和迁移；cache line 分离减少假共享却不会消除真实通信。

## mutex 与 condition_variable：等待、关闭与排空

### 专题说明

#### 30 秒面试回答

mutex 保护共享状态，condition_variable 让线程在状态不满足要求时释放锁并等待，醒来后重新获得锁。等待应检查谓词，状态更新也应参与同一 mutex 协议，这样才能把“检查条件”和“进入等待”接起来。通知不保存事件，醒来不代表一定有数据。队列还需要定义关闭语义：示例拒绝新入队，保留已接受的数据供消费者排空，所有线程退出后才销毁对象。

本文以 C++20 为准，示例只使用标准库，验证环境为 Linux 上的 GCC 13.3。互斥锁和条件变量不提供 FIFO 公平性，也不保证等待在某个时间内完成。

#### 核心概念

| 对象或状态    | 在本例中的职责                 | 使用前提                                 |
| ------------- | ------------------------------ | ---------------------------------------- |
| `mutex_`      | 保护元素、索引、数量和关闭状态 | 相关访问都持有这把锁                     |
| `unique_lock` | 管理等待期间的解锁与重锁       | 调用 wait 时由当前线程持锁               |
| `not_empty_`  | 等待非空或关闭                 | `closed_` 为真或 `size_` 非零            |
| `not_full_`   | 等待有空间或关闭               | `closed_` 为真或 `size_` 小于 `Capacity` |
| `closed_`     | 拒绝后续入队，允许已有项出队   | 在锁内从 false 变为 true，不重新打开     |

`condition_variable` 的等待函数接收 `unique_lock<mutex>`。同时在同一个条件变量上等待的线程必须使用同一个 mutex；`lock_guard` 不提供等待所需的显式解锁与重锁接口。unique_lock、条件变量前提

条件变量不记录业务数据或累计通知次数。生产者先完成入队而消费者尚未开始等待时，数据仍在队列中。消费者取得锁后发现非空便直接取走，无须补领一次通知。

#### 原理深入

##### 从状态检查进入等待

一次 wait 包含“释放 mutex 并进入等待”“解除等待”“重新获得 mutex”三个阶段，其中释放与进入等待是一个原子部分。每个条件变量上的通知及等待阶段按一个与 happens-before 一致的未指定全序发生。这不表示所有共享内存操作都自动得到同步。条件变量操作顺序

消费者持锁检查到队列为空时，生产者暂时不能在同一锁内入队。消费者调用 wait，释放锁并进入等待后，生产者才能持锁修改状态并通知。若生产者更早完成入队，消费者检查时就能看到非空，跳过等待。两种顺序都不需要把通知保存为令牌。

谓词重载相当于在条件不满足时反复等待。除了虚假唤醒，另一消费者也可能在被通知的线程重获锁之前先取走数据。因此“重新检查”和“修改队列”要放在同一临界区，不能检查后解锁，再使用刚才的结果。

##### 数据可见性由哪条链保证

本例的发布顺序可以写成：

```text
生产者持锁写入 values_[tail]，更新 size
    → 生产者 unlock(mutex_)
    → 消费者成功 lock(mutex_)，包括 wait 内的重锁
    → 消费者在锁内读取 size 和对应元素
```

同一 mutex 的解锁与后续成功获得所有权的加锁同步，再结合线程内顺序，建立写入到读取的 happens-before。只调用 notify，不能替代这条共享数据访问协议。mutex 同步要求、数据竞争与先行关系

##### atomic 标志仍可能错过通知

下面只描述错误时序，不运行可能挂住的程序。假设消费者拿着 mutex 检查一个原子 ready，而生产者写 ready 时完全不使用该 mutex：

| 顺序 | 消费者                      | 生产者                     |
| ---- | --------------------------- | -------------------------- |
| 1    | 读取 ready，结果为 false    |                            |
| 2    | 尚未调用 wait               | 写 ready=true，调用 notify |
| 3    | 调用 wait，释放锁并进入等待 | 已经离开，不再通知         |

这个标志可以没有数据竞争，但通知发生时消费者尚未等待，之后可能一直睡眠。更强的原子内存序不会消除该时序窗口。采用本例的同锁状态协议，生产者在消费者释放锁前无法完成状态修改；若改用其他原子等待方案，则要重新核对它的状态与等待规则。

#### 数据结构/系统内部实现

##### 队列状态与提交点

`BoundedQueue<Capacity>` 用固定数组存 int，始终保持 `0 <= size_ <= Capacity`，head 和 tail 落在数组范围内。互斥锁保护这些成员，因此不需要原子索引。一次成功入队在锁内写入元素并增加数量；出队在锁内取值并减少数量。索引按容量回绕，满与空由 size 区分。

等待结束后，push 先检查 closed，保证 close 提交后不再接受新项。pop 先检查 size；已关闭但非空时仍能取出元素，已关闭且为空才结束。close 在锁内更新状态，随后向两个等待组广播。即使当时没有等待者，后来的操作也会检查到关闭状态。

两个条件变量用于区分生产者和消费者。若把两类线程混在一个条件变量上，只用 notify_one，可能唤醒业务谓词仍为假的线程，而能推进的另一类线程继续阻塞。分组通知减少这种问题，但不赋予任何线程 FIFO 次序或无饥饿保证。

##### 解锁后通知与寿命

示例在提交队列变更后先解锁，再通知另一组等待者。这允许接收者直接竞争已经释放的锁；实际是否减少唤醒开销取决于实现与调度。持锁通知同样合法，不能把通知位置写成普适性能结论。

解锁后还要使用条件变量，因此队列必须继续存活。示例中队列早于 worker 构造，所有 worker join 后才离开队列作用域。若其他线程能在解锁后销毁对象，这个通知顺序就需要额外的寿命保护。对整个队列，notify_all 后立刻析构也不够：被唤醒者仍会重获 mutex 并访问状态。条件变量自身的析构前提不能代替容器及其锁的完整生命周期检查。条件变量析构约束

##### 超时只描述等待协议

手写循环若每次都调用完整时长的 wait_for，会在每次醒来后重置预算。可以在操作开始时用 `steady_clock` 计算一次绝对 deadline，反复使用它。单次调用带谓词的 wait_for 本身已按一个截止点处理内部重试，无须再套一个重置时长的外层循环。steady_clock、等待重载

带谓词的 wait_until 返回是否最终满足谓词。即使 deadline 已过，谓词为真仍可成功；等待超时后也会在锁内最后检查一次。示例的队列 API 因而不是“过期后禁止提交”的接口。交易请求若有严格的业务有效期，应另外规定提交点的时钟检查及过期拒绝，不能从 wait 返回 true 推导准时完成。重获锁和线程调度也会延迟函数返回。超时规格

#### C++ runnable demo

程序检查空、满、索引回绕、重复关闭、关闭后的入队拒绝和 FIFO 排空。跨线程部分验证 close 与空队列 pop、满队列 push 的竞争，结果不依赖 worker 是否已经进入 wait。传输测试先正常接收 128 项，再注入一次生产者异常，确认已经接受的 37 项仍按顺序排空。

```cpp include=examples/mutex-condition-variable.cpp

```

在提供 C++20 线程支持的 GCC 环境编译，不定义 NDEBUG，以保留断言：

```bash
g++ -std=c++20 -O2 -pthread -Wall -Wextra -Wpedantic -Werror examples/mutex-condition-variable.cpp -o /tmp/condvar-demo
/tmp/condvar-demo
```

预期成功输出：

```text
accepted=128 drained=128 injected_failure=0
accepted=37 drained=37 injected_failure=1
empty, full, close, drain and failure checks passed
```

单线程边界检查使用已经到达的 deadline，验证超时状态及“谓词已经满足时仍可成功”的规则；不比较耗时。并发测试的 30 秒 deadline 只是防挂兜底，超时会作为测试失败报告，不是性能要求，也不能证明同步正确。由于锁获取和调度本身没有确定上界，它也不替代测试进程外的超时管理。

生产者异常会被保存，随后关闭队列，健康消费者排空后 join。consumer 写入的数组、计数及异常指针由主线程在 join 后读取，join 建立完成到读取的同步关系。jthread::join

消费者自身异常时会关闭队列并向主线程报告失败；这个路径不宣称所有已接受项都已处理。同步原语本身失效，或关闭时再次抛异常，不在本例的可恢复范围内。示例只传 int，没有任意 T 的抛出移动、持久化重试或消费者接管协议，也没有验证多生产者、多消费者的全部执行。

#### 高频追问

##### close 与 stop_token 怎么配合？

close 是队列协议中的状态变化，stop_token 表达协作停止请求。普通 condition_variable 不会因 jthread 的停止请求自动醒来；C++20 condition_variable_any 提供带 stop_token 的等待重载，返回结果仍说明谓词是否满足。可中断等待

若要求排空，通常先停止接收新工作，再让消费者处理到“关闭且为空”。消费者简单地执行“收到 stop 就退出”，会留下已经接受的数据。本例通过 close 协议退出，worker 不依赖 jthread 的停止令牌。消费者故障时，生产系统应明确剩余队列由谁接管、已处理位置如何记录，或如何报告无法继续处理。

##### jthread 是否让关闭流程自动正确？

joinable 的 jthread 析构会请求停止并 join，但它不知道用户的队列谓词；如果工作线程不能从等待中退出，析构仍可能等下去。普通 thread 在仍 joinable 时析构会 terminate。示例显式 close 和 join，并保证被引用的队列、结果与异常状态活得更久。jthread 生命周期、thread 析构

##### 锁保护了队列，为什么还要讨论异常？

unique_lock 的 RAII 能在离开作用域时释放锁，但不会恢复已经修改的元素。泛化为任意 T 时，移动到输出参数可能先改变源对象再抛出；直接复制 int 的提交规则不能原样推广。可以限制元素操作不抛异常，或让队列转移所有权明确的句柄，并把复杂业务处理放到锁外。

#### 容易答错的点

| 说法                            | 修正                                                 |
| ------------------------------- | ---------------------------------------------------- |
| notify 的次数就是可消费次数     | 可消费数量保存在队列状态中，通知不为未来等待者累计   |
| wait 返回就可以直接访问元素     | 先持锁检查谓词，真实通知后也可能被其他线程抢先消费   |
| ready 是 atomic，就没有丢唤醒   | 原子访问不连接谓词检查与进入条件变量等待的时序       |
| 必须持锁 notify，否则错误       | 持锁或解锁后通知都可正确，状态协议与对象寿命必须满足 |
| wait_until 返回 true 就没有过期 | true 表示谓词为真，不能证明在截止点前提交            |
| close 意味着队列立即为空        | 本例保留已有项，消费者排空后才结束                   |
| mutex 按申请先后顺序授予所有权  | C++ 标准没有给出这样的公平性保证                     |
| join 成功说明业务处理成功       | join 只等待线程结束，业务结果和异常仍需检查          |

#### 性能分析

固定容量 int 队列的一次已满足条件的入队或出队只做常数个索引与元素操作，空间为 O(Capacity)。包含加锁、条件等待和重新调度的完整调用没有由此得到 O(1) 的墙钟耗时保证。短临界区也可能在竞争、抢占或资源紧张时出现较长等待。

notify_all 使更多线程竞争同一 mutex，可能增加无效唤醒和重检。notify_one 的工作量更集中，但需要确保被通知的等待组与状态变化匹配。批量入队若只通知一个消费者，还要检查是否由该消费者继续排空、是否需要更多并行消费者，以及后续通知由谁发出。

比较方案时固定容量、生产者与消费者数量、到达分布和处理成本，记录吞吐、队列深度、入队等待、端到端 p50/p99/p99.9，并区分稳定负载与突发积压。记录 CPU 放置和调度环境，观察唤醒与锁竞争；不能只测空队列的无竞争路径。本文未测性能，不从测试完成速度推导延迟上界或某种通知顺序更快。

#### Quant/Low-Latency 场景

行情解析后向后续处理线程交付消息时，有界队列限制内存增长，也会把下游拥塞传回生产者。若生产者负责持续读取网络，阻塞入队还可能影响接收进度。满队列策略必须与数据语义相符：可合并的状态更新需要明确合并规则，不允许缺项的增量流则需要失败标记和恢复流程，不能静默丢弃后继续使用不完整状态。

在退出交易服务或替换组件时，停止接收、关闭队列、排空已接受消息、确认处理结果和 join 是不同步骤。队列已排空只说明元素被取走；若业务处理发生在锁外，还需要单独确认处理完成与外部提交结果。消费者失败时应保留可核对的进度，避免把线程已经结束解释为消息已经送达。

要求很低的尾延迟时，可以评估忙等或分阶段等待，但要计入 CPU 占用和资源竞争。是否使用阻塞队列应由负载与延迟预算决定；固定容量及 mutex 正确性不会自动给出实时调度保证。

#### 相关专题

- C++ 内存模型：沿 mutex 或原子操作建立写入与读取的 happens-before。
- shared_mutex：读写所有权和公平性边界，理解不同锁的适用条件。
- RAII 与异常安全：解锁、回滚和业务提交的保证分别是什么。
- 对象生命周期与布局：队列、同步原语及线程借用的销毁顺序。

#### 分层面试题

先写出共享状态、它所属的 mutex 和等待谓词，再画出等待、通知与关闭之间的执行顺序。工程题需要说明已接受数据的去向，以及动态测试能验证到哪一层。

### 配套代码示例

文件：`mutex-condition-variable.cpp`

~~~~cpp
#include <array>
#include <cassert>
#include <chrono>
#include <condition_variable>
#include <cstddef>
#include <exception>
#include <iostream>
#include <mutex>
#include <stdexcept>
#include <thread>

using Clock = std::chrono::steady_clock;
enum class Status { success, closed, timeout };

template <std::size_t Capacity>
class BoundedQueue {
    static_assert(Capacity > 0);
    std::array<int, Capacity> values_{};
    std::size_t head_ = 0;
    std::size_t tail_ = 0;
    std::size_t size_ = 0;
    bool closed_ = false;
    std::mutex mutex_;
    std::condition_variable not_empty_;
    std::condition_variable not_full_;

public:
    Status push_until(int value, Clock::time_point deadline) {
        std::unique_lock lock(mutex_);
        if (!not_full_.wait_until(lock, deadline, [this] {
                return closed_ || size_ < Capacity;
            })) {
            return Status::timeout;
        }
        if (closed_) {
            return Status::closed;
        }
        values_[tail_] = value;
        tail_ = (tail_ + 1) % Capacity;
        ++size_;
        assert(size_ <= Capacity);
        lock.unlock();
        not_empty_.notify_one();
        return Status::success;
    }

    Status pop_until(int& result, Clock::time_point deadline) {
        std::unique_lock lock(mutex_);
        if (!not_empty_.wait_until(lock, deadline, [this] {
                return closed_ || size_ != 0;
            })) {
            return Status::timeout;
        }
        if (size_ == 0) {
            assert(closed_);
            return Status::closed;
        }
        result = values_[head_];
        head_ = (head_ + 1) % Capacity;
        --size_;
        lock.unlock();
        not_full_.notify_one();
        return Status::success;
    }

    void close() {
        {
            std::lock_guard lock(mutex_);
            closed_ = true;
        }
        not_empty_.notify_all();
        not_full_.notify_all();
    }
};

void check_boundaries() {
    BoundedQueue<2> queue;
    const auto expired = Clock::now();
    int value = -1;
    assert(queue.pop_until(value, expired) == Status::timeout && value == -1);
    // A true predicate permits progress even when the deadline has passed.
    assert(queue.push_until(10, expired) == Status::success);
    assert(queue.push_until(20, expired) == Status::success);
    assert(queue.push_until(30, expired) == Status::timeout);
    assert(queue.pop_until(value, expired) == Status::success && value == 10);
    assert(queue.push_until(30, expired) == Status::success); // Ring wraparound.
    queue.close();
    queue.close();
    assert(queue.push_until(40, expired) == Status::closed);
    assert(queue.pop_until(value, expired) == Status::success && value == 20);
    assert(queue.pop_until(value, expired) == Status::success && value == 30);
    value = -1;
    assert(queue.pop_until(value, expired) == Status::closed && value == -1);
}

void check_close_races(bool initially_full) {
    BoundedQueue<1> queue;
    const auto deadline = Clock::now() + std::chrono::seconds(30);
    if (initially_full) {
        assert(queue.push_until(7, deadline) == Status::success);
    }
    Status status = Status::timeout;
    std::exception_ptr worker_error;
    int output = -1;
    std::jthread worker([&] {
        try {
            status = initially_full ? queue.push_until(8, deadline)
                                    : queue.pop_until(output, deadline);
        } catch (...) {
            worker_error = std::current_exception();
        }
    });
    // Correct whether the worker begins waiting before or after this call.
    queue.close();
    worker.join();
    if (worker_error) {
        std::rethrow_exception(worker_error);
    }
    assert(status == Status::closed && output == -1);
    if (initially_full) {
        assert(queue.pop_until(output, deadline) == Status::success && output == 7);
    }
    assert(queue.pop_until(output, deadline) == Status::closed);
}

struct InjectedProducerFailure {};

void check_transfer(bool fail_producer) {
    constexpr std::size_t total = 128;
    constexpr std::size_t fail_after = 37;
    BoundedQueue<4> queue;
    std::array<int, total> received{};
    std::size_t received_count = 0; // Consumer-owned until join.
    std::size_t accepted_count = 0; // Main-thread-owned.
    std::exception_ptr consumer_error;
    std::exception_ptr producer_error;
    const auto deadline = Clock::now() + std::chrono::seconds(30);

    // All referenced state outlives consumer. Construction failure precedes input.
    std::jthread consumer([&] {
        try {
            for (;;) {
                int value = 0;
                const auto status = queue.pop_until(value, deadline);
                if (status == Status::closed) {
                    break;
                }
                if (status == Status::timeout) {
                    throw std::runtime_error("consumer watchdog expired");
                }
                if (received_count == received.size()) {
                    throw std::runtime_error("unexpected extra item");
                }
                received[received_count++] = value;
            }
        } catch (...) {
            consumer_error = std::current_exception();
            queue.close();
        }
    });

    try {
        for (std::size_t i = 0; i < total; ++i) {
            if (fail_producer && i == fail_after) {
                throw InjectedProducerFailure{};
            }
            const auto status = queue.push_until(static_cast<int>(i + 1), deadline);
            if (status != Status::success) {
                throw std::runtime_error("producer could not enqueue");
            }
            ++accepted_count;
        }
    } catch (...) {
        producer_error = std::current_exception();
    }
    queue.close();
    consumer.join();
    if (consumer_error) {
        std::rethrow_exception(consumer_error);
    }

    bool injected = false;
    if (producer_error) {
        try {
            std::rethrow_exception(producer_error);
        } catch (const InjectedProducerFailure&) {
            injected = true;
        }
    }
    assert(injected == fail_producer);
    assert(accepted_count == (fail_producer ? fail_after : total));
    assert(received_count == accepted_count);
    for (std::size_t i = 0; i < received_count; ++i) {
        assert(received[i] == static_cast<int>(i + 1));
    }
    std::cout << "accepted=" << accepted_count << " drained=" << received_count
              << " injected_failure=" << injected << '\n';
}

int main() {
    try {
        check_boundaries();
        check_close_races(false);
        check_close_races(true);
        check_transfer(false);
        check_transfer(true);
        std::cout << "empty, full, close, drain and failure checks passed\n";
    } catch (const std::exception& error) {
        std::cerr << "demo failed: " << error.what() << '\n';
        return 1;
    } catch (...) {
        std::cerr << "demo failed with an unexpected exception\n";
        return 1;
    }
}
~~~~

### 面试问答

#### mutex 和 condition_variable 在阻塞队列里分别承担什么职责？

mutex 保护队列内容、索引、数量和关闭状态的并发访问，并通过解锁与后续成功加锁建立同步。condition_variable 让线程在当前状态不满足要求时等待通知或超时。是否可以入队或出队由受保护状态上的谓词决定，条件变量不替代互斥访问。

#### condition_variable::wait 为什么接收 unique_lock，而不是 lock_guard？

wait 需要释放 mutex 并进入等待，唤醒后重新获取 mutex，再返回给调用者。unique_lock 提供解锁、重新加锁及所有权状态，lock_guard 没有这些操作。调用前当前线程必须通过该 unique_lock 持有锁；同时在同一个 condition_variable 上等待的线程还必须使用同一 mutex。

#### 收到通知后为什么还要在锁内重新检查谓词？

等待可能虚假唤醒；即使有真实通知，另一个消费者也可能先取得 mutex 并取走数据。通知只让等待线程有机会继续，不能替它保留一个元素。谓词重检与后续取走操作必须处于同一临界区，可使用 wait 的谓词重载完成循环。

#### 没有线程等待时调用 notify_one，后来的 wait 能收到这次通知吗？

条件变量不为未来等待者保存一次通知。若生产者先在锁内入队，后来的消费者在同一锁内能看到非空状态，就不需要等待。需要保存的是队列内容、计数或状态；不能把通知次数当成已经积累的事件数。

#### notify_one 和 notify_all 分别保证什么，不保证什么？

notify_one 在有阻塞等待者时解除其中一个的等待，notify_all 解除所有当前等待者的等待。两者都不保证线程立即运行、按 FIFO 获取 mutex，或醒来时业务谓词仍为真。逐项入队可唤醒一个消费者；关闭影响所有等待者，通常要通知所有相关等待组。

#### 示例中队列关闭后还有元素，pop 应当返回 closed 吗？

不应当。该队列的契约是关闭后拒绝新 push，已经接受的元素仍可出队。消费者等待 closed 或非空，返回后先检查是否有元素；只有队列已关闭且为空才返回 closed。若一看到 closed 就退出，尚未排空的元素会被留下。

#### 生产者写入数组后，消费者读取元素的 happens-before 链是什么？

生产者在 mutex 内写元素并更新数量，然后解锁；该解锁与消费者之后成功获得同一 mutex 的加锁操作同步。消费者随后在锁内读取元素，因此写入通过这条链先行于读取。notify 用于推动等待者继续，不能单独替代共享数据所需的同步协议。

#### 把 ready 改成 atomic，生产者在锁外写 ready 并通知，是否就不会丢唤醒？

原子访问可以消除该标志上的数据竞争，但消费者可能先读到 false，生产者随后在消费者实际等待前写 true 并通知，消费者最后才进入等待。没有后续通知时它可能一直等待。即使使用顺序一致原子也没有把检查与进入等待连成协议；应让状态修改参与同一 mutex 协议，或另行证明所选等待机制。

#### 修改状态后应先解锁再 notify，还是持锁 notify？

在状态按同一 mutex 协议修改且对象寿命充足时，两种顺序都可正确。解锁后通知可减少被唤醒线程立即竞争仍被持有的锁的机会，但不能保证更快。持锁通知也合法；若解锁后对象可能被销毁，必须先解决寿命问题，不能对已经销毁的条件变量调用 notify。

#### 循环中反复 wait_for(lock, 100ms) 为什么可能超出总等待预算？

若每次醒来发现条件不满足又重新等待完整 100ms，先前已经等待的时间没有扣除，总预算就会被不断重置。应先计算 steady_clock 的绝对 deadline 并在整个操作中复用，或直接使用一次带谓词的 wait_for。即便如此，重获锁与调度也可能使函数晚于 deadline 返回。

#### 带谓词的 wait_until 返回 true，能证明操作在 deadline 前完成吗？

不能。返回 true 表示最终谓词为真；即便截止点已过，初始谓词为真时也可以直接继续，超时唤醒后还会在持锁时最后检查谓词。示例的 deadline 限制等待条件的过程，并非严格禁止过期提交。若业务要求过期拒绝，需要在提交点另加时钟检查并明确边界语义。

#### jthread 析构会 request_stop，普通 condition_variable 等待会自动醒来吗？

不会，普通 condition_variable 的 wait 没有 stop_token 参数，停止请求也不会自动改变队列的关闭状态。C++20 condition_variable_any 有接收 stop_token 的等待重载，但醒来后仍需区分谓词满足和停止。要保证排空，不能让消费者仅因为收到停止请求就跳过已接受的数据。

#### 生产者和消费者共用一个条件变量，再只调用 notify_one，有什么进展风险？

同一个等待组中可能有等待非满的生产者和等待非空的消费者，notify_one 不根据业务谓词挑选线程。被唤醒者的条件可能仍为假，它再次睡眠，而本可推进的另一类线程继续阻塞。可使用 not_full 和 not_empty 分组通知，或在适当状态变化时 notify_all 并接受额外竞争；仍不能承诺公平性。

#### 把示例的 int 改成任意 T 时，为什么不能直接承诺同样的异常保证？

T 的构造、移动或输出赋值可能抛异常；例如出队时先把元素移动坏了再抛出，数量即使没变也未必还能恢复原值。需要明确元素的异常约束与提交顺序，或用句柄转移避免复杂对象在锁内移动。持锁 RAII 只保证解锁，不自动保证队列内容回滚，也应避免锁内调用任意用户代码。

#### 生产者异常与消费者异常，为什么需要不同的数据处置判断？

生产者停止新增后，健康消费者仍可把已接受数据排空；示例验证了这一点。消费者自身失败时，close 能阻止新增并唤醒其他线程，却不能证明剩余数据已处理。生产系统需保留剩余项、记录已处理位置并报告失败，按业务契约重试或接管；不能把 close 或 join 成功当作业务处理完成。

#### 如何测试队列关闭竞争，而不依赖 sleep 后线程一定已经进入 wait？

让关闭与操作任意竞争，检查两种顺序都应满足的契约；例如没有触发 watchdog 时，空队列 pop 与 close 竞争应返回 closed。用确定状态验证空、满、回绕和排空，用唯一 ID 检查接受与消费的对应关系。watchdog 只帮助报告可能卡住，压力测试和 sanitizer 无报告也不能代替协议证明；若要证明某路径实际被覆盖，需要额外可观察的同步点。

#### 用 mutex 队列承接行情突发，容量有界就能保证延迟有界吗？

容量限制内存和积压项数，但生产者可能阻塞，锁竞争和操作系统调度也没有由该队列给出的确定上界。std::mutex 不保证 FIFO 公平性。应根据上游是否允许背压制定满队列策略，记录排队时间、等待分布与超时；无法丢失的增量流还需要故障或恢复流程，不能静默丢弃后继续声称状态有效。

#### close 后立刻销毁队列，为什么即使已经 notify_all 也不够？

被唤醒线程可能仍在重新获取 mutex，之后还会检查状态、读取元素或再次等待；通知者也可能尚未完成解锁后的 notify。完整队列及其状态必须活到这些访问结束。可先阻止新调用、关闭并通知，再 join 所有使用线程，最后销毁对象；条件变量析构的最低前提不能替整个队列的寿命作保证。

## shared_mutex：读多写少的边界

### 专题说明

#### 30 秒面试回答

shared_mutex 允许多个共享读者或一个独占写者。共享区必须真正只读，返回数据还要保证解锁后的生命周期。标准没有原子升级或公平性保证；读后改应释放读锁、获取写锁并重验。短临界区的读写锁可能比 mutex 更慢，需测读写等待与尾延迟。

#### 核心概念

| 操作         | 正确搭配                 | 约束                         |
| ------------ | ------------------------ | ---------------------------- |
| 只读共享对象 | shared_lock              | 不得藏有懒更新或非原子统计写 |
| 修改共享对象 | unique_lock              | 所有访问遵循同一同步约定     |
| 返回数据     | 锁内复制快照             | 解锁后不可借用可能失效的引用 |
| 读后改       | 释放共享锁，再独占锁重验 | 中间有竞争窗口               |

shared_mutex 不提供递归所有权。不要在持有同一把共享锁时再请求独占锁，也不要把“本机实现似乎可行”当成标准保证。规范边界见 shared mutex requirements。

#### 原理深入

共享锁的解锁与后续成功获取之间存在标准规定的同步关系，使受保护对象的读写可以排序；关键是所有访问都遵守协议。const 成员函数不代表绝对无写入：mutable 缓存、内部 lazy initialization 或访问计数可能仍有写操作。

版本检查模式把“读到的状态”与“准备提交的修改”联系起来。线程先取快照，再获得独占锁；若版本改变，放弃或重算。如果只解锁后再上写锁而不重验，就可能覆盖其他写者的新值。它不是原子升级，而是乐观读、受锁保护的条件提交。

返回容器元素引用时，需要区分引用与迭代器的失效条件。`std::map` 没有 `rehash`；`std::unordered_map::rehash` 会使该容器的迭代器失效，但不会使元素引用或指针失效。两种容器删除对应元素后，指向该元素的引用都会失效，见 关联容器要求 与 无序容器要求。

引用仍有效也不代表解锁后可以任意访问：另一个线程可能删除该元素，或与调用者发生未同步的冲突读写，后者可能构成 data race。demo 在锁内复制两个字段，解锁后使用独立的值；大对象可研究不可变快照与 shared_ptr，但不能忽略引用计数和回收代价。

#### 数据结构/系统内部实现

概念实现可以使用“活跃读者数、写者活动标志、等待队列”。不同标准库、平台、构建配置可能委托 pthread rwlock，或使用 mutex + condition_variable；公平和唤醒策略不是可移植契约。

即使没有业务写者，每次共享锁的获取/释放也可能修改共享读者计数，导致多个 CPU 争夺该计数所在的 cache line。读者共享数据不等于同步元数据只读。底层布局与策略需对照具体 libstdc++ 实现。

#### C++ runnable demo

四个读者读取 version/checksum 一致快照，一个写者提交 5000 次更新。最后检查过期版本拒绝。线程数量不影响正确性证明，但没有证明任何公平或延迟上界。

```cpp include=examples/shared-mutex.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Werror -pthread examples/shared-mutex.cpp -o /tmp/shared-demo
/tmp/shared-demo
```

该示例只用小整数，checksum 是验证字段一致性的教学不变量，不是安全校验。断言检查 `version + checksum == 0`，没有用某个精确调度次序作为测试前提。

#### 高频追问

“读多写少，读写锁一定更好？”不一定。若临界区只有两次内存读取，并发读取带来的收益可能低于锁元数据竞争。先用 mutex 作为基线，逐渐加长读取工作，找到真实负载下的交叉点。

“如何避免 writer 长时间等待？”标准 shared_mutex 没有公平性参数；可以更换具有已知策略的实现、限制读者批次，或改用单写者发布不可变快照，但每种方案都需要回收、内存和延迟方面的测量。

#### 容易答错的点

- map 的 operator[] 可能插入元素，不能把它放进所谓只读共享区；查找用 find/at 并处理不存在。
- shared_lock 允许并发访问，不允许数据竞争。
- 释放读锁再获取写锁不是原子升级，必须重验状态。
- 公平性依赖实现，不能宣称所有平台写者优先。
- 不要在锁内做网络 I/O、日志磁盘写入或不受控回调。

#### 性能分析

固定数据集和线程绑定，扫描读写比例、读取时长、写入批量及读线程数。分别统计读等待、写等待、持锁时间及 p99.9，而不是只报总 QPS。测试里保留真实写者，纯读 benchmark 无法暴露 writer starvation 风险。

同一物理核 SMT 与跨 NUMA 两种放置会改变锁元数据通信成本。不可变快照可减少读侧加锁，但 shared_ptr 引用计数仍会写共享状态，且大对象复制及最后一个读者触发的析构可能造成抖动。

#### Quant/Low-Latency 场景

低频更新的风控配置、证券元信息表可考虑读写锁，前提是读取开销足够大且允许等待。每笔订单必须触达的热路径，优先评估单线程所有权或不可变版本快照；不要在未测量前直接套用 RCU。撤回旧版本需要证明所有读者已不再使用。

#### 相关专题

- C++ memory model：锁与原子的共同正确性语言。
- CPU cache / false sharing：共享计数的硬件成本。
- 后续规划：RCU / epoch、mutex 基线、可线性化快照、线程安全 LRU。

#### 分层面试题

回答时分清标准保证、实现策略和业务约束。题目来源为知识推导，不代表任何公司的面试记录。

### 配套代码示例

文件：`shared-mutex.cpp`

~~~~cpp
#include <atomic>
#include <cassert>
#include <iostream>
#include <mutex>
#include <shared_mutex>
#include <thread>
#include <vector>

struct Snapshot { int version; int checksum; };
class Config {
    mutable std::shared_mutex mutex_;
    Snapshot state_{0, 0};
public:
    Snapshot read() const {
        std::shared_lock lock(mutex_);
        return state_; // copy before unlocking; never return an internal reference
    }
    bool replace_if_version(int expected, int next) {
        std::unique_lock lock(mutex_);
        if (state_.version != expected) return false;
        state_ = {next, -next};
        return true;
    }
};
int main() {
    Config config;
    std::atomic<bool> start{false};
    std::atomic<int> errors{0};
    std::vector<std::thread> readers;
    for (int r = 0; r < 4; ++r) readers.emplace_back([&] {
        while (!start.load(std::memory_order_acquire)) std::this_thread::yield();
        for (int i = 0; i < 5000; ++i) {
            const auto snapshot = config.read();
            if (snapshot.version + snapshot.checksum != 0) errors.fetch_add(1, std::memory_order_relaxed);
        }
    });
    std::thread writer([&] {
        start.store(true, std::memory_order_release);
        for (int i = 0; i < 5000; ++i) {
            const bool updated = config.replace_if_version(i, i + 1);
            assert(updated);
        }
    });
    writer.join();
    for (auto& reader : readers) reader.join();
    assert(errors.load() == 0);
    assert(config.read().version == 5000);
    assert(!config.replace_if_version(0, 9000)); // stale-version rejection
    std::cout << "consistent snapshots; version=5000; stale update rejected\n";
}
~~~~

### 面试问答

#### shared_mutex 允许哪些并发持锁方式？

允许多个线程同时拥有共享锁，或一个线程拥有独占锁。共享与独占互斥。读取代码必须遵守无写入约定，锁不会自动识别被保护对象。

#### shared_lock 和 unique_lock 有什么区别？

shared_lock 管理共享所有权，适合真实只读访问；unique_lock 管理独占所有权，用于修改。两者都利用 RAII 管理释放，但允许的并发关系不同。

#### const 方法持共享锁就一定安全吗？

不一定。const 方法可修改 mutable 成员，内部库也可能懒初始化。应审计真实写入和返回对象生命周期，而非仅看方法签名。

#### 在 shared_lock 下调用 map[] 有问题吗？

operator[] 在键不存在时会插入，从而修改容器，与其他读者竞争。只读路径应用 find 或 at，并明确缺失键处理，不能依赖键大概率存在。

#### 标准保证读写锁不会饿死写者吗？

没有通用的公平性或无饥饿保证。不能把某个平台的读者或写者优先策略当成可移植契约，延迟要求需结合实现与压力测试。

#### 如何安全地从读阶段转到写阶段？

结束共享所有权，再获取独占锁，在独占区重新检查读阶段的前提，例如 version。不能持有读锁递归请求写锁，也不能假设间隙没有其他写者。

#### 为什么不应该返回受锁保护容器的引用？

函数返回后锁已释放，其他线程可能修改、删除或重排元素，引用不再安全。可在锁内复制值，或设计延续锁寿命/不可变快照的显式接口。

#### 读写锁为什么在纯读负载也会争用？

共享锁实现通常维护读者计数等同步元数据，获取和释放都可能写同一 cache line。业务数据只读，不代表锁的管理状态没有写竞争。

#### version 条件更新解决什么问题？

它让写者确认读阶段所依据的状态仍然有效，防止在锁切换窗口覆盖其他写者的更新。若失败则重算或拒绝，不应盲目继续提交。

#### 锁内调用用户回调会有什么风险？

回调耗时不受控，可能获取其他锁、递归进入当前对象或执行 I/O，引发尾延迟和死锁。通常复制必要数据后在锁外回调，并规定一致性语义。

#### 如何判断风控配置表该不该用 shared_mutex？

测量读取时长、更新频率、读者数量和读写等待分位数，与普通 mutex 及不可变快照比较。风控热路径对等待的约束可能比平均 QPS 更关键。

#### 不可变 shared_ptr 快照是否免费？

不是。引用计数可能引发共享写流量，构建新快照有复制/分配成本，最后一个引用释放还可能在读线程触发析构。需要分析这些成本所在的线程。

#### 怎样构造能暴露 writer 延迟的 benchmark？

在持续读流量下保留真实写者，记录写请求到获得锁的延迟分布，同时扫描临界区长度与线程绑定。只测纯读吞吐不会发现写等待问题。

#### 交易热路径采用单写者有什么代价？

可减少共享写入与锁竞争，但跨线程读取要通过消息或快照获取状态，还需处理排队、背压和快照滞后。低竞争不等于没有端到端延迟。

#### 采用 epoch 回收替代锁需证明什么？

必须证明旧对象回收前所有可能访问它的读者都离开相关 epoch，且停滞读者的处理有界或可观测。仅发布新指针并不能安全释放旧对象。

## SPSC 队列：回绕、槽位生命周期与排空

### 专题说明

#### 30 秒面试回答

SPSC 是单生产者、单消费者队列。本例用有界环和一个保留空槽区分空满，生产者 release 发布构造好的元素，消费者 acquire 后移出；消费者销毁槽内对象，再 release 允许生产者复用。索引同步必须同时覆盖这两个方向。满时调用失败并保留输入，排队重试和停止由调用方处理，队列销毁前必须停止访问并 join。

#### 核心概念

`write` 指向下一次写入位置，只有生产者推进；`read` 指向下一次读取位置，只有消费者推进。这里的 `Slots` 是物理槽数，可用容量为 `Slots - 1`。`read == write` 表示空，`next(write) == read` 表示满。保留空槽简化了状态编码，也意味着创建 5 个槽只能存 4 条消息。

每个 `optional<T>` 在无值、构造完成、移出及销毁之间转换。队列传递的是拥有资源的值，出队不返回槽位引用。调用者拿到返回值后可以继续处理，生产者随后复用原槽位不会改变该返回值。本例 `Packet` 使用 `unique_ptr<Resource>` 转移所有权；泛型类型也必须遵守移动后的对象约定，不能把悬空的外部借用包装成所谓“拥有值”。

一次失败表示当前调用没有取得元素或空位，不提供全队列实时快照。远端索引读取可以滞后，因此失败允许保守；调用方可按协议重试。SPSC 前提也包括不并发重置、不在工作线程仍访问时销毁。顺序边界测试由同一线程先后充当两端，满足没有同侧并发访问的要求。

#### 原理深入

##### 两个方向分别保护什么

生产者获得可用位置后，先执行 `slots_[write].emplace(...)`，再 release 推进 `write`。消费者 acquire 观察到允许读取该元素的发布后，才移动槽内负载。对于消费者一次观察到多个已发布元素的情况，生产者在被观察到的 release 之前完成的构造也被覆盖。同步依据见 atomic ordering。

```text
生产者：构造槽内 T → write.store(release)
                              ↓ 被消费者 acquire 观察
消费者：write.load(acquire) → 移出 T → reset 槽位
```

另一条链从消费者返回生产者。`reset()` 销毁槽内已移动的对象后，消费者才 release 推进 `read`。生产者 acquire 观察到允许该槽位重用的推进，才能在同一 optional 中构造新值。它保护的不仅是普通字段读取，还包括旧对象的生命周期结束和新对象的开始，参见 对象生命周期。

```text
消费者：移出 T → reset 槽位 → read.store(release)
                                     ↓ 被生产者 acquire 观察
生产者：read.load(acquire) → 在获准槽位构造下一轮 T
```

本端索引只有本端写，读取它不负责接收对端的数据，因而使用 relaxed。远端索引承担上述同步责任，不能只因“索引本身是 atomic”就去掉 acquire。普通槽位与 optional 的状态标记都依靠这两条链获得安全访问顺序。

##### 回绕为何不允许覆盖未消费对象

索引始终位于 `[0, Slots)`。`next` 到达最后一个位置时回到零，没有无界递增计数，也不要求槽数是二次幂。每次推进前检查边界，生产者无法跨过保留空槽追上消费者，消费者也不能超过已发布写位。

从某一端看来，对方原子索引的观察受 原子一致性规则 约束，不能在已观察过较新修改后退回更早的修改。滞后观察至多让本端提前报告满或空；单写者、推进检查和保留槽共同阻止它把绕回的数值解释成可跨越未交接区域的许可。这里没有 CAS 根据旧数值认领槽位，不能把这套推理直接用于 MPSC 或 MPMC。

##### 负载抛异常时，索引不变还不够

移动构造抛出时，源对象可能已经改变。出队若只保证 `read` 未推进，并不能保证下一次还可取到原消息。本例要求 `T` 的移动构造和析构均不抛异常，保持“移出、销毁、允许复用”转换完整。`Packet` 不可复制，也没有默认构造函数，表明这些能力不是队列的必要前提。

`noexcept` 是接口约束，不保证函数不加锁、不分配或执行时间有界。泛型使用者仍须检查负载实现。`optional` 的 移动构造、emplace 与 reset 分别承担结果构造、槽内构造和销毁；返回局部 optional 时即使没有 NRVO，受约束的移动也可完成。

#### 数据结构/系统内部实现

队列包含固定的 `array<optional<T>, Slots>` 和两个原子索引。初始化只创建无值的 optional，不预先创建 `Slots` 个 `T`。成功入队在一个空 optional 内移动构造对象，成功出队将对象移入返回值，再 reset 原槽。失败路径不访问槽位内容。

| 路径     | 元数据与负载动作                           | 返回后的所有权     |
| -------- | ------------------------------------------ | ------------------ |
| 入队成功 | 检查远端 read，构造槽内值，发布 write      | 槽内值接管移动结果 |
| 入队失败 | 发现未取得空位，未执行移动                 | 调用者保留输入     |
| 出队成功 | 检查远端 write，移动结果，reset，发布 read | 返回值持有消息     |
| 出队失败 | 未取得已发布元素，不访问槽内值             | 无返回消息         |

`Packet` 的资源在启动线程前分配。传输期间仅移动拥有者，消费者持有的返回值离开作用域时释放资源。`Counters` 使用原子计数避免测试本身引入数据竞争；这些统计操作不是队列算法的组成部分。示例故意保留简单索引布局，缓存行隔离和远端索引缓存留给受控性能实验。

没有并发 `size()`、`clear()` 或在线 `close()` API。分别读取两个索引不能自动得到同一时刻的队列大小；观测接口需要说明一致性要求。默认析构会清理仍有值的槽位，但前提是所有访问已经停止。清理未消费消息的资源与完成业务消费是两件不同的事。

#### C++ runnable demo

程序分三类验证：确定性的空满与回绕测试、静止但未排空队列的析构、有限条数的并发 FIFO 传输。调用线程是唯一消费者，另一个 `jthread` 是唯一生产者。两端预先约定每轮 6000 条，消费全部消息后显式 join；没有在线关闭功能或超时取消协议。

```cpp include=examples/spsc-queue.cpp

```

```bash
g++ -std=c++20 -O2 -pthread -Wall -Wextra -Wpedantic -Werror examples/spsc-queue.cpp -o /tmp/spsc-demo
/tmp/spsc-demo
g++ -std=c++20 -O1 -g -pthread -Wall -Wextra -Wpedantic -Werror -fno-omit-frame-pointer -fsanitize=address,undefined -fno-pie -no-pie examples/spsc-queue.cpp -o /tmp/spsc-san
/tmp/spsc-san
g++ -std=c++20 -O1 -g -pthread -Wall -Wextra -Wpedantic -Werror -fno-omit-frame-pointer -fsanitize=thread -fno-pie -no-pie examples/spsc-queue.cpp -o /tmp/spsc-tsan
/tmp/spsc-tsan
```

代码为可移植 C++20，以上是 Linux GCC 测试命令。正常运行输出以 `SPSC checks passed; resources=55282` 开头；最后的 `always_lock_free` 是实现性质，不应把其他平台返回 0 当作功能错误。计数来自边界测试的 1280 个资源、未排空清理的 2 个资源和并发传输的 54000 个资源。

边界测试使用物理槽数 2、3、5，分别可存 1、2、4 条；每种执行 128 轮填满、失败保留输入、消费一个、重试成功及排空。它们保证覆盖相应状态，不依赖操作系统安排出一次“恰好满队列”的调度。并发测试用物理槽数 2、3、17，每种运行三轮，逐条检查序列号和校验值，join 后检查所有 Resource 已释放。索引范围和每轮传输条数有界，等待对端的重试次数没有固定上界。

本机 WSL、GCC 13.3.0 的正常和 ASan/UBSan 构建运行通过。独立 TSan 构建成功，启动时报 `ThreadSanitizer: unexpected memory mapping`，未得到该工具的竞争检查结果。GCC 插桩选项 说明 TSan 与 ASan 需分开使用。有限运行无报告也不能代替前述同步证明。

#### 高频追问

“为什么不用一个 done 标志让消费者结束？”在线服务可以添加，但须定义最后发布和排空顺序。生产者在最后一条成功入队后 release 设置 done，之后不再发布。消费者若一次出队失败，再 acquire 读到 done 为真，必须重新出队检查并继续排空；只有确认关闭后的再次空结果才可退出。先前的空观察可能发生在最后发布之前，不能用它证明队列已经排空。这个协议还依赖只有该生产者关闭，以及不在关闭后继续写。

“队列为空时，主线程为什么仍要 join？”生产者最后推进 write 后可能仍在执行函数尾部，空队列只描述队列状态。成功的 join 等待该线程完成，并与线程完成同步，之后才可销毁它仍可能访问的对象。

“把 read、write 都改为 seq_cst 能支持两个生产者吗？”更强内存序不能补上槽位认领协议。两个生产者仍可能处理同一个位置；用 fetch_add 预留位置也不等于内容已经构造完成。必须区分预留、完成和发布，并重新证明容量与复用规则。

“能否让消费者拿着槽位引用直接处理？”可以设计相应 API，但引用有效期必须延长到处理结束，之后才能发布 read。当前实现把值移出后立即释放槽位；返回内部引用再推进 read 会让生产者覆盖消费者仍在访问的对象。

#### 容易答错的点

- 只解释生产者到消费者的发布，会漏掉消费者销毁后允许生产者重建的反向同步。
- `std::move` 不会在满队列检查之前自动取走资源。本例失败可重试，别先推进输入位置再看返回值。
- `optional` 的有值标记也是普通状态，需要同一槽位的同步保护；它不会自动成为并发容器。
- `try_pop` 为空不表示生产结束，资源被析构也不表示消息被业务处理。
- 索引回绕采用显式范围归零，本例没有依赖无符号单调计数溢出来恢复正确性。
- 移动和析构不抛异常只能满足状态转换约束，不能单凭这个声明推导低延迟或进展保证。

#### 性能分析

每次 try 调用的元数据路径没有重试循环，检查次数有界。总成本还包含 `T` 的移动、析构及返回值构造，不能对任意 `T` 承诺固定时间。槽位存储为 `O(Slots × sizeof(optional<T>))`，初始化与最终逐槽清理随槽数增长，负载外部拥有的内存另计。

`atomic<size_t>` 是否 lock-free 属于实现性质，见 atomic lock-free property。即使本机该类型总是 lock-free，负载操作和调用方的重试仍需单独分析。满时循环直到成功依赖消费者取得进展；`yield()` 不保证立刻调度对方，也不给重试次数上界。本例不把整个传输过程称为 wait-free。

测量时区分一次 try 的成本、空满重试和从到达到处理完成的排队延迟。记录容量、到达速率、占用分布和失败次数，控制核心拓扑、线程绑定与内存放置。将连续小值、预分配资源句柄和逐条分配负载分别测试，避免把分配器或指针追踪的差异归到索引算法上。

相邻原子索引可能产生伪共享，分离缓存行或缓存远端索引值得做对照，但需要验证目标平台和刷新规则。批量发布可减少共享索引流量，也会推迟消费者看见消息，应同时比较吞吐和 p50/p99/p99.9。闭环生产者在队列满时停止生成新工作，可能隐藏真实到达过程的排队压力；报告时说明负载模型。本章没有计时数据，也未测得优化收益。

#### Quant/Low-Latency 场景

行情解析线程到策略线程是一条可能满足 SPSC 的链路：一个发布端、一个消费端，队列内保持 FIFO。若多个解析线程合并到同一队列，就已经改变前提。按连接或分区建立多个 SPSC 可以保留单写者条件，但合并后的跨源顺序要由上层协议定义。

队列满时应依据消息语义选择背压。无法丢失的状态增量不能被静默覆盖；若系统决定拒收或丢弃，必须记录缺口，让依赖该状态的下游进入失效和恢复流程。某些可合并快照允许保留较新状态，但这需要显式合并协议，不能由生产者擅自修改消费者拥有的槽位。

停机时先停止接受新工作，完成约定的最后发布，再确认关闭并排空，等待线程退出后释放存储。若不要求处理剩余消息，也应记录被丢弃范围并按业务策略结束；示例中的未排空析构测试只证明资源清理安全。在线故障、超时和取消还需额外状态，本例有限条数协议没有覆盖这些场景。

#### 相关专题

- C++ memory model：补齐 acquire/release 与 happens-before 的基础规则。
- CPU cache 与伪共享：设计索引布局和线程放置的对照实验。
- RAII 与异常安全：理解移动失败、资源拥有者与销毁边界。
- mutex 与 condition_variable：对照阻塞等待、关闭谓词与通知协议。

#### 分层面试题

L1 检查队列状态、失败所有权和结束条件；L2 追踪同一槽位跨两轮复用的同步与生命周期；L3 将这些约束放进背压、停机和性能实验。回答时说明物理槽数、调用者数量、负载操作及停止协议，不能只写出两个原子索引就省略前提。

### 配套代码示例

文件：`spsc-queue.cpp`

~~~~cpp
#include <array>
#include <atomic>
#include <cassert>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <memory>
#include <optional>
#include <thread>
#include <type_traits>
#include <utility>
#include <vector>

// Exactly one producer and one consumer. No concurrent reset or destruction.
// Slots counts physical slots; one slot is reserved to distinguish full/empty.
template <class T, std::size_t Slots>
class SpscQueue {
    static_assert(Slots >= 2);
    static_assert(std::is_nothrow_move_constructible_v<T>);
    static_assert(std::is_nothrow_destructible_v<T>);

    std::array<std::optional<T>, Slots> slots_{};
    std::atomic<std::size_t> write_{0};
    std::atomic<std::size_t> read_{0};

    static constexpr std::size_t next(std::size_t index) noexcept {
        return index + 1 == Slots ? 0 : index + 1;
    }

public:
    static constexpr std::size_t capacity = Slots - 1;
    SpscQueue() = default;
    SpscQueue(const SpscQueue&) = delete;
    SpscQueue& operator=(const SpscQueue&) = delete;

    // On false, item is untouched. Only the producer may call this operation.
    bool try_push(T&& item) noexcept {
        const auto write = write_.load(std::memory_order_relaxed);
        const auto after = next(write);
        if (after == read_.load(std::memory_order_acquire)) return false;
        assert(!slots_[write].has_value());
        slots_[write].emplace(std::move(item));
        write_.store(after, std::memory_order_release);
        return true;
    }

    // Returns an owning value, never a reference into storage about to be reused.
    std::optional<T> try_pop() noexcept {
        const auto read = read_.load(std::memory_order_relaxed);
        if (read == write_.load(std::memory_order_acquire)) return std::nullopt;
        assert(slots_[read].has_value());
        std::optional<T> result(std::in_place, std::move(*slots_[read]));
        slots_[read].reset();
        read_.store(next(read), std::memory_order_release);
        return result;
    }
};

struct Counters {
    std::atomic<std::size_t> created{0};
    std::atomic<std::size_t> destroyed{0};
    std::atomic<std::size_t> live{0};
};

struct Resource {
    Counters& counters;
    std::uint64_t sequence;
    std::uint64_t checksum;

    Resource(Counters& counts, std::uint64_t id) noexcept
        : counters(counts), sequence(id), checksum(id ^ 0x5a5aULL) {
        counters.created.fetch_add(1, std::memory_order_relaxed);
        counters.live.fetch_add(1, std::memory_order_relaxed);
    }
    ~Resource() noexcept {
        counters.destroyed.fetch_add(1, std::memory_order_relaxed);
        counters.live.fetch_sub(1, std::memory_order_relaxed);
    }
};

struct Packet {
    std::unique_ptr<Resource> resource;
    Packet(Counters& counts, std::uint64_t id)
        : resource(std::make_unique<Resource>(counts, id)) {}
    Packet(Packet&&) noexcept = default;
    Packet& operator=(Packet&&) noexcept = default;
    Packet(const Packet&) = delete;
    Packet& operator=(const Packet&) = delete;
    ~Packet() = default;
};

static_assert(!std::is_default_constructible_v<Packet>);
static_assert(!std::is_copy_constructible_v<Packet>);
static_assert(std::is_nothrow_move_constructible_v<Packet>);
static_assert(std::is_nothrow_destructible_v<Packet>);

void check_packet(const Packet& packet, std::uint64_t expected) {
    assert(packet.resource);
    assert(packet.resource->sequence == expected);
    assert(packet.resource->checksum == (expected ^ 0x5a5aULL));
}

template <std::size_t Slots>
void boundary_test(Counters& counts) {
    SpscQueue<Packet, Slots> queue;
    constexpr auto capacity = decltype(queue)::capacity;
    for (std::size_t cycle = 0; cycle < 128; ++cycle) {
        assert(!queue.try_pop());
        for (std::size_t i = 0; i < capacity; ++i) {
            Packet packet(counts, i);
            const bool pushed = queue.try_push(std::move(packet));
            assert(pushed && !packet.resource);
        }
        Packet pending(counts, capacity);
        const auto* owned = pending.resource.get();
        const bool full_push = queue.try_push(std::move(pending));
        assert(!full_push && pending.resource.get() == owned);
        check_packet(pending, capacity);
        {
            auto first = queue.try_pop();
            assert(first);
            check_packet(*first, 0);
        }
        const bool retried = queue.try_push(std::move(pending));
        assert(retried && !pending.resource);
        for (std::size_t expected = 1; expected <= capacity; ++expected) {
            auto packet = queue.try_pop();
            assert(packet);
            check_packet(*packet, expected);
        }
        assert(!queue.try_pop());
        assert(counts.live.load(std::memory_order_relaxed) == 0);
    }
}

void undrained_destruction_test(Counters& counts) {
    {
        SpscQueue<Packet, 3> queue;
        Packet first(counts, 10);
        Packet second(counts, 11);
        const bool a = queue.try_push(std::move(first));
        const bool b = queue.try_push(std::move(second));
        assert(a && b && counts.live.load(std::memory_order_relaxed) == 2);
        // No thread is active: destroying engaged optional slots is now safe.
    }
    assert(counts.live.load(std::memory_order_relaxed) == 0);
}

template <std::size_t Slots>
void transfer_test(Counters& counts) {
    constexpr std::size_t count = 6000;
    // Allocation happens before thread startup; the queue only moves ownership.
    std::vector<Packet> input;
    input.reserve(count);
    for (std::size_t i = 0; i < count; ++i) input.emplace_back(counts, i);
    SpscQueue<Packet, Slots> queue;
    std::jthread producer([&] {
        for (auto& packet : input) {
            while (!queue.try_push(std::move(packet))) std::this_thread::yield();
            assert(!packet.resource);
        }
    });
    // The calling thread is the sole consumer. Both sides know the exact count.
    for (std::size_t expected = 0; expected < count;) {
        auto packet = queue.try_pop();
        if (!packet) {
            std::this_thread::yield();
            continue;
        }
        check_packet(*packet, expected);
        ++expected;
    }
    producer.join();
    assert(!queue.try_pop());
    assert(counts.live.load(std::memory_order_relaxed) == 0);
    assert(counts.created.load(std::memory_order_relaxed) ==
           counts.destroyed.load(std::memory_order_relaxed));
}

int main() {
    Counters counts;
    boundary_test<2>(counts);
    boundary_test<3>(counts);
    boundary_test<5>(counts);
    undrained_destruction_test(counts);
    for (int round = 0; round < 3; ++round) {
        transfer_test<2>(counts);
        transfer_test<3>(counts);
        transfer_test<17>(counts);
    }
    assert(counts.created.load(std::memory_order_relaxed) == 55282);
    assert(counts.destroyed.load(std::memory_order_relaxed) == 55282);
    std::cout << "SPSC checks passed; resources="
              << counts.destroyed.load(std::memory_order_relaxed)
              << "; always_lock_free=" << std::atomic<std::size_t>::is_always_lock_free
              << '\n';
}
~~~~

### 面试问答

#### SPSC 中的单生产者、单消费者具体限制哪些操作？

同一队列的入队路径由一个执行者负责，出队路径由一个执行者负责，两者可以并发。不能同时让两个线程调用 try_push，也不能让两个线程调用 try_pop。构造应在启动使用线程之前完成，销毁和重置须等所有访问停止。

#### 本例物理槽数为 5 时，可存几条消息，怎样判断空和满？

可存 4 条消息。read 与 write 相等表示空，next(write) 与 read 相等表示满，始终保留一个空槽区分两种状态。物理槽数和可用容量必须在接口中说清，否则容易产生越界预期或容量少一的问题。

#### try_push 返回 false 时，传入 std::move(packet) 会丢掉消息吗？

本例先检查是否有空位，失败时不执行移动构造，所以 packet 保留原资源。std::move 只是允许移动的类型转换，真正转移发生在槽位 emplace 时。调用者可以保留同一条消息重试，成功后才推进输入位置。

#### 为什么槽位用 optional<T>，而不是启动时构造 Slots 个 T？

optional 可以先处于无值状态，在生产者获得槽位后构造 T，消费者移出后 reset 销毁槽内对象。这允许本例使用没有默认构造函数的 Packet，并明确每一轮复用的生命周期。optional 本身没有线程安全保证，仍依赖两条索引同步链。

#### 消费者得到空结果，能否马上判断生产已经结束？

不能。空结果只表示本次读取没有取得已发布元素，生产者可能随后发布，原子读取也不保证获取全局最新状态。本例消费者事先知道总条数，收到全部条目才结束；在线服务则需要额外关闭协议。

#### 队列对象和资源统计对象应在何时销毁？

必须先停止所有队列访问并 join 使用线程，再销毁队列；统计对象还必须活到最后一个 Resource 析构之后。排空是业务上的消费要求，静止队列也能安全销毁未消费的 optional 值，但这不等于消息已经被业务处理。

#### 消费者凭什么安全读取生产者构造的普通 Packet？

生产者先在槽位完成 Packet 构造，再 release 写 write；消费者 acquire 读到相应发布或包含此前发布的后续推进，才读取该槽位。构造经由同步关系 happens-before 消费读取。数据成员不必各自变成 atomic，但不能越过已发布边界访问。

#### 消费者释放 read 为什么也要用 release，生产者为何需要 acquire？

消费者先移出负载并 reset 槽内 optional，然后 release 推进 read。生产者 acquire 看到允许该槽位复用的推进后，才能重新 emplace。该方向保护旧对象的访问和销毁发生在新对象构造之前，省略它会让读写或生命周期操作缺少跨线程顺序。

#### 自己的索引用 relaxed 读取，是否也能把远端索引降为 relaxed？

不能按同一个理由处理。自己的索引只由本端修改，线程内顺序和原子一致性支持读取自身推进结果。远端索引承担跨线程发布数据或释放槽位的职责，acquire 与对端 release 建立同步；只保证原子读写并不足以保护普通槽位。

#### 环索引不断重复同一个数，为什么这里不需要 CAS 的 ABA 标签？

本例不通过 CAS 将旧值当成仍未变化的所有权证据。两端各自独占推进一个索引，保留空槽限制双方不能越过对方一整圈，原子一致性限制同一观察者退回更早的修改。正确性仍需要这些不变量；把相同索引方案搬到多生产者队列不能沿用本证明。

#### 为什么本例限制 T 的移动构造和析构都不抛异常？

出队需要先移动，再销毁槽内对象，最后发布槽位可复用。若移动抛出，原值可能已经变化，而读索引尚未推进，重试语义会变复杂。本例选择 noexcept 约束让状态转换完整执行；这种约束不证明操作不会分配、加锁或耗时很长。

#### 只给队列增加 done 原子标志，消费者怎样避免漏掉最后一条？

由生产者在最后一次入队成功后 release 设置 done，之后不再发布。消费者若先尝试出队失败，再 acquire 看到 done 为真，应重新检查队列并继续排空；只有确认关闭后的再次空结果才可退出。关闭前的空观察不能代表最后一次发布已被观察。

#### 行情解析线程向策略线程传消息，满队列时应怎样设计背压？

先按消息语义决定阻塞等待、拒绝、降载还是触发恢复，不能默默覆盖未消费槽位。需要保留失败消息的所有权、统计积压和失败次数，定义最大等待与停机行为。若丢弃会造成增量状态缺口，应使下游状态失效并执行相应恢复流程。

#### 怎样测量 SPSC 延迟，避免只测到空队列和资源分配开销？

区分 try 操作成本、满空重试和入队到处理完成的延迟，记录负载速率、容量、占用分布及失败次数。固定线程和内存放置，分开预分配与逐条分配负载，报告吞吐和尾分位数。闭环生产会在阻塞时停止施压，需解释该负载是否代表真实到达过程。

#### 把读写索引分到不同缓存行，为什么还不能承诺固定收益？

两端写入相邻索引可能引起伪共享，分离布局值得测量。但槽位本身、远端索引读取和资源指针追踪仍会产生访存，收益也取决于核心拓扑和负载。对齐值应依据目标实现验证，比较同样业务量的吞吐、尾延迟和缓存指标，不能从布局变化直接推导倍数。

#### try_push 没有循环，能否直接宣布整个系统 wait-free？

不能。元数据路径的算法步骤有界，但 atomic<size_t> 是否 lock-free 取决于实现，T 的移动和析构还可能执行耗时或阻塞操作。调用方满时反复重试依赖消费者继续运行，线程调度也影响完成。必须说明讨论的是哪层操作及其原语前提。

#### 现在线程数增加为两个生产者，能否仅把 write 改为 fetch_add？

不能。两个生产者可能同时认领或越过可用槽位，预先推进索引又会让消费者看到尚未构造完成的数据。多生产者设计需要分别处理位置预留、初始化完成、发布次序和回收，可能采用每槽序列等协议；原 SPSC 的单写者证明已经失效。

#### 怎样验证回绕和资源寿命，而不等某次线程调度碰巧触发边界？

先用容量一和非二次幂槽数做顺序状态测试：填满、失败保留消息、释放一个、成功重试、按序排空，并重复跨多圈。再做固定条数的并发传输，逐条核对序列和校验值，join 后检查资源创建销毁一致。Sanitizer 是补充，不能替代不变量和同步证明。

## 连接生命周期：状态、截止时间与陈旧事件

### 专题说明

#### 30 秒面试回答

连接需要一个明确拥有者，统一处理建立、I/O、关闭和回收。非阻塞 connect 不能见到可写就算成功，要检查 SO_ERROR。读 EOF 与写关闭分别记录，优雅关闭先拒绝新输出、排空待发数据，再关闭写方向并等待对端，整个过程有截止时间。事件和异步结果使用槽位加代次识别连接，避免 fd 复用后误操作新对象。

#### 核心概念

内核 TCP 状态描述协议进度，应用状态还要管理输出队列、回调、认证和业务请求。`draining` 是本章的应用状态，表示停止接收新输出并等待已接受数据排空；它不等于某个 TCP FIN 状态。连接建立完成也只表示传输通道可用，应用握手或登录成功应有自己的条件。

本例规定单线程事件循环是 owner，只有它变更连接状态、使用或关闭 fd。工作线程若需要参与，只提交拥有值的结果和稳定 Handle，由 owner 处理。这样可串行化状态变化，但不能消除旧任务、旧事件或可重入回调带来的寿命问题。

fd、对象地址和应用 Handle 也有不同用途。fd 是当前系统资源编号，地址用于一次受控借用，Handle 是可重新验证的逻辑身份。本例 Handle 包含槽位和 generation；每次派发都核对槽内对象仍然存在，且代次相同。

#### 原理深入

##### 建立完成需要两层结果检查

非阻塞 TCP connect 立即返回零时连接完成；返回 `EINPROGRESS` 时保持 `connecting`，等待完成相关就绪，再读取 SO_ERROR。必须先检查 `getsockopt` 系统调用是否成功，再检查写入输出参数的错误值。就绪事件只提供检查机会，失败连接也可能产生可写或错误事件，见 connect(2) 和 getsockopt(2)。

SO_ERROR 会取出并清除挂起错误，定义见 socket(7)。由 owner 统一读取并记录结果，避免一个回调取走错误后，另一个回调把后续零值误解成原连接一直成功。若连接失败，关闭旧 socket，再按策略创建新的尝试；不要把失败后的 socket 状态当成可随意重用。

##### 读方向结束与本地关闭计划分开

对于非零长度的流读取，收到 EOF 表示该接收方向的数据已结束，仍要检查应用解析器是否有截断帧，见 recv(2)。它不自动禁止本端发送。本例协议允许在读 EOF 后准备最后响应，显式请求关闭后才停止接受新输出。

`begin_drain` 进入 `draining`，pending 归零后执行 `shutdown(SHUT_WR)`，成功后进入 `write_closed`。此时继续接收，直到 read_eof 为真或截止到达。读 EOF 先到和本地半关闭先到，两种顺序都必须处理；shutdown(2) 与 RFC 9293 §3.6.1 描述了两个方向的独立性。

本地 pending 归零只说明应用输出缓冲已交给本地发送路径。内核中可能仍有数据，对端也可能尚未执行业务。模型的 `sent` 事件表示一次已确认的本地字节进度，不是假设对端应用已经收到确认。

##### 截止限制等待，不能代替调度

连接建立和关闭使用绝对截止时间。重复关闭请求最多缩短期限，不能每来一次请求就重新延长。真实等待采用单调时钟，EINTR 后重新计算剩余预算，不能从头再等完整超时。

模型只有收到 `tick` 事件才检查时间；owner 不处理事件时，状态不会自行清理。真实 poll 也受时间粒度和调度迟延影响，见 poll(2)。因此“配置两秒等待预算”和“程序一定在两秒内完成关闭”是不同承诺，后者不是本例提供的保证。

#### 数据结构/系统内部实现

模型的单槽 Owner 保存 `optional<Connection>`、当前代次和退休标记。Connection 保存 fd 模型编号、阶段、pending、read_eof、截止及结束原因。pending 最大为 32，所有增加先检查剩余预算，进度事件不能消耗超过现有 pending 的字节。

| 阶段           | 接受新输出     | 下一步或结束条件                                  |
| -------------- | -------------- | ------------------------------------------------- |
| `connecting`   | 否             | 检查过的连接结果决定 open 或错误；tick 可触发超时 |
| `open`         | 是，受容量限制 | 记录读 EOF；关闭请求进入 draining                 |
| `draining`     | 否             | 继续已有输出；归零后写半关闭，或错误/超时         |
| `write_closed` | 否             | 等待读 EOF，或错误/超时                           |
| `closed`       | 否             | 保存原因，回收对象，失效旧 Handle                 |

关闭动作先把对象标为 closed，关闭模型 fd 一次；`apply` 返回后 Owner 才 reset optional。它不会在正在执行的方法中销毁该对象。真实系统若允许用户回调重入，应进一步规定借用作用域和延迟回收，不能仅凭单线程就立即删除仍被调用栈引用的对象。

处理过一个事件后，同一批结果中可能仍有该连接的旧事件。epoll(7) 专门讨论事件缓存中的关闭问题。移除内核关注项和 close 不会把已经返回到用户态的条目凭空删除。派发时重新校验 Handle，可以拒绝旧事件和异步结果；若把已悬空的裸指针直接解引用，再去检查其中代次，顺序已经错了。

代次使用 uint64_t，仍是有限空间。本例在最大代次连接结束后将槽位退休，不回绕复用。正式系统可选择更换身份空间，或在确认所有旧任务和事件排空后重建，但需要相应证明。模型只模拟假 fd 42 的重复使用，不假设 Linux 必须按某个顺序分配编号。

#### C++ runnable demo

代码包含两个分开的验证层：`model` 中的状态机、假时间事件和记录动作，以及本机 loopback 上的真实非阻塞 TCP connect。模型的 close、shutdown 只记次数，不调用系统；真实部分不执行代次复用或优雅排空流程。

```cpp include=examples/connection-lifecycle.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/connection-lifecycle.cpp -o /tmp/connection-lifecycle
/tmp/connection-lifecycle
g++ -std=c++20 -O1 -g -Wall -Wextra -Wpedantic -Werror -fno-omit-frame-pointer -fsanitize=address,undefined -fno-pie -no-pie examples/connection-lifecycle.cpp -o /tmp/connection-lifecycle-san
/tmp/connection-lifecycle-san
```

本机 WSL、GCC 13.3.0 的正常构建和 ASan/UBSan 均通过，输出 `lifecycle checks passed; stale handles rejected; generation retired; SO_ERROR=0`。断言是验证的一部分，编译时不要定义 `NDEBUG`。

模型确定性覆盖连接未完成时拒绝输出、容量上限、部分发送、两个方向关闭的两种顺序、关闭后拒绝新输出、重复请求不延长期限、连接错误、建立超时、排空超时、半关闭动作失败、重复事件、旧代次以及代次耗尽。超时例在十个待发字节中已推进三个，记录剩余七个被丢弃；它只描述本地进度，没有判断远端业务结果。

真实部分绑定 `127.0.0.1` 的临时端口，创建非阻塞 client；connect 若进行中，则以 steady_clock 维护两秒 poll 预算。完成提示之后读取 SO_ERROR，非零值或系统调用失败都会退出报错。两秒是用户态等待预算，调度可能让返回更晚。测试没有调用 accept 后的业务处理、没有外部网络，也未用真实 fd 复用验证 generation。

实际 fd 由不可复制 RAII 对象独占，离开作用域关闭一次。Linux close 的错误不做盲目重试，以免误关后来复用的编号，依据见 close(2)。示例省略析构中的关闭错误日志；这项省略不改变应用应保存主要连接失败原因的要求。

#### 高频追问

“已经取消工作任务，为什么还要检查 generation？”取消和完成可能交错，结果也可能已经排队。完成消息仍携带旧 Handle，owner 收到后必须验证。结果值应自行拥有数据；不要让工作线程在对象关闭后继续访问捕获的 `Connection&`。

“shared_ptr 能否替代 Handle？”它能延长内存寿命，却不保证对象仍处于允许输出的阶段，也不说明结果属于当前会话。即使拿到了强引用，仍要检查逻辑状态。长期保留强引用还可能延长缓冲占用，取消和资源预算需要另外规定。

“收到 HUP 就直接 close 可以吗？”HUP 可能与尚未读出的数据同时出现，不能跳过必要读取和 EOF/解析检查。连接策略也可能要求完成已有响应。应结合实际 I/O 结果、应用协议和关闭阶段决定动作，而不是只根据一个事件位丢弃全部状态。

“优雅关闭超时后，是不是应该无限等到 pending 归零？”截止的目的就是限制资源占用。到期后按协议和业务策略终止，记录尚未提交的字节及未确认请求。若业务不允许简单丢弃，应在上层保存可恢复状态，而不是让网络连接永久阻塞退出。

#### 容易答错的点

- 可写只触发连接完成检查，SO_ERROR 才给出对应结果；读取选项成功不等于连接成功。
- 读 EOF 与写方向可用性分开；应用允许最后响应是协议选择，不是所有服务必须采用的策略。
- pending 为零描述本地输出进度，不提供对端业务完成保证。
- `epoll_ctl(DEL)` 不清除已经返回的用户态事件，派发仍需验证对象身份。
- 代次比较要发生在取得安全对象访问之前，不能先解引用已失效指针。
- 大位宽只使代次耗尽更少见，不能把有限计数写成永不回绕。

#### 性能分析

本例模型只有一个槽，身份查询和单次状态转换是有界常数工作；实际连接表、计时器和输出缓冲的成本取决于数据结构。把大量连接都集中在同一个 owner 可能降低同步复杂度，也可能让慢回调推迟所有连接的关闭检查，需要限制每轮工作量。

观测应包括各阶段连接数量、pending 字节、建立失败和关闭原因、超时后丢弃量、陈旧事件拒绝次数，以及截止到实际清理的延迟。报告建立和关闭延迟的分位数，控制连接尝试速率、对端读取速度、网络环境及事件循环负载。仅测一条空闲 loopback 连接，无法推导繁忙服务的关闭尾延迟。

连接失败时的重连也消耗 fd、内存和事件处理预算。设置并发尝试上限、重连退避和全局待发上限，测量失败风暴下是否仍能及时处理已有连接。该示例没有性能计时数据，真实 loopback 只作功能核查。

#### Quant/Low-Latency 场景

交易会话断开时，网络层应报告建立失败、I/O 错误、正常方向关闭或关闭超时，并保留发送进度和会话身份。业务层再区分哪些请求未发送、哪些已确认，以及哪些结果未知。不能把 timeout 直接映射成“订单未成交”，也不能无条件重发所有已提交请求。

来自风控、持久化或路由工作线程的迟到结果可能属于上一条会话。结果携带请求身份、会话代次和拥有数据，投递回 owner 后校验；重连后的新 fd 不能自动继承旧任务的输出权限。取消只限制后续工作，不能抹去已经到达对端的请求。

进程退出时先停止接受新业务，再推动各连接排空，并用共同停机预算约束全部等待。到期后记录未确认业务并关闭资源，持久化或恢复机制接管剩余责任。等待网络“看起来安静”不能代替明确的停机状态和业务确认。

#### 相关专题

- epoll：LT vs ET：理解 readiness、事件缓存和单轮处理预算。
- TCP framing：把接收 EOF 与解析器截断状态联系起来。
- RAII 与异常安全：管理 fd 和错误路径中的唯一拥有者。
- 对象生命周期与布局：区分对象仍存活、借用有效和存储已回收。

#### 分层面试题

L1 说明连接状态和各层完成条件；L2 跟踪同一事件批次中的身份、借用与回收；L3 处理重连、迟到任务和未知业务结果。设计评审应同时写出成功路径、截止触发者及资源最终由谁释放，避免让“关闭连接”承担未定义的多层含义。

### 配套代码示例

文件：`connection-lifecycle.cpp`

~~~~cpp
#include <algorithm>
#include <cassert>
#include <cerrno>
#include <chrono>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <limits>
#include <optional>
#include <stdexcept>
#include <system_error>
#include <utility>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>

namespace model {
using Tick = std::uint64_t;
enum class Phase { connecting, open, draining, write_closed, closed };
enum class Reason { none, graceful, connect_error, io_error, timeout };
enum class Kind { connect_result, enqueue, sent, peer_eof, begin_drain, tick, io_error };
struct Event { Kind kind; std::uint64_t value = 0; int error = 0; };
struct Handle { std::size_t slot; std::uint64_t generation; };
struct Snapshot {
    Phase phase;
    std::size_t pending;
    bool read_eof;
};

// These actions are recorded, not syscalls. Fake fd numbers are never used by Linux.
struct Actions {
    unsigned closes = 0;
    unsigned shutdowns = 0;
    int last_closed = -1;
    bool fail_shutdown = false;
    void close(int fd) noexcept { ++closes; last_closed = fd; }
    bool shutdown_write(int) noexcept { ++shutdowns; return !fail_shutdown; }
};

class Connection {
    Actions& actions_;
    int fd_;
    Phase phase_ = Phase::connecting;
    std::size_t pending_ = 0;
    bool read_eof_ = false;
    Tick deadline_;
    Reason reason_ = Reason::none;

    void close_once(Reason reason) noexcept {
        if (phase_ == Phase::closed) return;
        phase_ = Phase::closed;
        reason_ = reason;
        actions_.close(std::exchange(fd_, -1));
    }
    void advance_close() noexcept {
        if (phase_ == Phase::draining && pending_ == 0) {
            if (!actions_.shutdown_write(fd_)) { close_once(Reason::io_error); return; }
            phase_ = Phase::write_closed;
        }
        if (phase_ == Phase::write_closed && read_eof_) close_once(Reason::graceful);
    }
public:
    Connection(Actions& actions, int fd, Tick deadline) noexcept
        : actions_(actions), fd_(fd), deadline_(deadline) {}
    Connection(const Connection&) = delete;
    Connection& operator=(const Connection&) = delete;
    ~Connection() { if (fd_ >= 0) actions_.close(std::exchange(fd_, -1)); }

    bool apply(Event event) noexcept {
        switch (event.kind) {
        case Kind::connect_result:
            if (phase_ != Phase::connecting) return false;
            if (event.error != 0) close_once(Reason::connect_error);
            else phase_ = Phase::open;
            return true;
        case Kind::enqueue:
            if (phase_ != Phase::open || event.value > 32 - pending_) return false;
            pending_ += static_cast<std::size_t>(event.value);
            return true;
        case Kind::sent:
            if ((phase_ != Phase::open && phase_ != Phase::draining) || event.value > pending_)
                return false;
            pending_ -= static_cast<std::size_t>(event.value);
            advance_close();
            return true;
        case Kind::peer_eof:
            if (phase_ == Phase::connecting || phase_ == Phase::closed) return false;
            read_eof_ = true;
            advance_close();
            return true;
        case Kind::begin_drain:
            if (phase_ == Phase::open) { phase_ = Phase::draining; deadline_ = event.value; }
            else if (phase_ == Phase::draining || phase_ == Phase::write_closed)
                deadline_ = std::min(deadline_, event.value); // A repeated request never extends it.
            else return false;
            advance_close();
            return true;
        case Kind::tick:
            if ((phase_ == Phase::connecting || phase_ == Phase::draining ||
                 phase_ == Phase::write_closed) && event.value >= deadline_)
                close_once(Reason::timeout);
            return true;
        case Kind::io_error:
            close_once(Reason::io_error);
            return true;
        }
        return false;
    }
    Snapshot snapshot() const noexcept { return {phase_, pending_, read_eof_}; }
    Reason reason() const noexcept { return reason_; }
};

// One-slot registry models a stable index + generation handle. Single-thread owner.
// dispatch has no user callback and never exports a borrowed Connection pointer.
class Owner {
    Actions& actions_;
    std::optional<Connection> connection_;
    std::uint64_t generation_;
    bool retired_ = false;
    Reason last_reason_ = Reason::none;
    std::size_t last_discarded_ = 0;
    bool matches(Handle handle) const noexcept {
        return handle.slot == 0 && handle.generation == generation_ && connection_.has_value();
    }
public:
    explicit Owner(Actions& actions, std::uint64_t generation = 1) noexcept
        : actions_(actions), generation_(generation) {}
    std::optional<Handle> create(int modeled_fd, Tick connect_deadline) {
        if (retired_ || connection_ || modeled_fd < 0) return std::nullopt;
        connection_.emplace(actions_, modeled_fd, connect_deadline);
        return Handle{0, generation_};
    }
    bool dispatch(Handle handle, Event event) {
        if (!matches(handle)) return false;
        const bool accepted = connection_->apply(event);
        if (connection_->snapshot().phase == Phase::closed) {
            last_reason_ = connection_->reason();
            last_discarded_ = connection_->snapshot().pending;
            connection_.reset(); // Reclaim only after apply returns.
            if (generation_ == std::numeric_limits<std::uint64_t>::max()) retired_ = true;
            else ++generation_;
        }
        return accepted;
    }
    std::optional<Snapshot> inspect(Handle handle) const noexcept {
        if (!matches(handle)) return std::nullopt;
        return connection_->snapshot();
    }
    Reason last_reason() const noexcept { return last_reason_; }
    std::size_t last_discarded() const noexcept { return last_discarded_; }
};

void tests() {
    Actions actions;
    Owner owner(actions);
    const auto old = *owner.create(42, 100);
    assert(!owner.dispatch(old, {Kind::enqueue, 1})); // Connecting cannot accept application output.
    assert(owner.dispatch(old, {Kind::connect_result})); // A checked SO_ERROR result of zero.
    assert(!owner.dispatch(old, {Kind::enqueue, 33}));
    assert(owner.dispatch(old, {Kind::enqueue, 8}));
    assert(owner.dispatch(old, {Kind::peer_eof}));
    assert(owner.inspect(old)->phase == Phase::open); // EOF does not close the send direction.
    assert(owner.dispatch(old, {Kind::enqueue, 2})); // This protocol allows a final response.
    assert(owner.dispatch(old, {Kind::begin_drain, 50}));
    assert(!owner.dispatch(old, {Kind::enqueue, 1}));
    assert(owner.dispatch(old, {Kind::sent, 4}));
    assert(owner.inspect(old)->pending == 6 && actions.shutdowns == 0);
    assert(!owner.dispatch(old, {Kind::sent, 7}));
    assert(owner.dispatch(old, {Kind::sent, 6}));
    assert(!owner.inspect(old) && owner.last_reason() == Reason::graceful);
    assert(actions.closes == 1 && actions.shutdowns == 1);
    assert(!owner.dispatch(old, {Kind::io_error}) && actions.closes == 1);

    const auto fresh = *owner.create(42, 100); // Deterministically reuse the modeled fd number.
    assert(fresh.generation != old.generation);
    assert(!owner.dispatch(old, {Kind::enqueue, 8})); // Delayed event or worker result is rejected.
    assert(!owner.dispatch({1, fresh.generation}, {Kind::io_error}));
    assert(owner.dispatch(fresh, {Kind::connect_result}));
    assert(owner.dispatch(fresh, {Kind::begin_drain, 50}));
    assert(owner.inspect(fresh)->phase == Phase::write_closed && actions.shutdowns == 2);
    assert(owner.dispatch(fresh, {Kind::begin_drain, 500}));
    assert(actions.shutdowns == 2);
    assert(owner.dispatch(fresh, {Kind::tick, 49}) && owner.inspect(fresh));
    assert(owner.dispatch(fresh, {Kind::tick, 50}));
    assert(owner.last_reason() == Reason::timeout && actions.closes == 2);

    const auto rejected = *owner.create(42, 100);
    assert(owner.dispatch(rejected, {Kind::connect_result, 0, ECONNREFUSED}));
    assert(owner.last_reason() == Reason::connect_error && actions.closes == 3);
    const auto connecting = *owner.create(42, 100);
    assert(owner.dispatch(connecting, {Kind::tick, 100}));
    assert(owner.last_reason() == Reason::timeout && actions.closes == 4);

    const auto stalled = *owner.create(42, 100);
    assert(owner.dispatch(stalled, {Kind::connect_result}));
    assert(owner.dispatch(stalled, {Kind::enqueue, 10}));
    assert(owner.dispatch(stalled, {Kind::sent, 3}));
    assert(owner.dispatch(stalled, {Kind::begin_drain, 20}));
    assert(owner.dispatch(stalled, {Kind::tick, 20}));
    assert(owner.last_discarded() == 7 && actions.closes == 5 && actions.shutdowns == 2);

    actions.fail_shutdown = true;
    const auto failure = *owner.create(42, 100);
    assert(owner.dispatch(failure, {Kind::connect_result}));
    assert(owner.dispatch(failure, {Kind::begin_drain, 20}));
    assert(owner.last_reason() == Reason::io_error && actions.closes == 6);
    actions.fail_shutdown = false;

    Owner exhausted(actions, std::numeric_limits<std::uint64_t>::max());
    const auto last = *exhausted.create(42, 100);
    assert(exhausted.dispatch(last, {Kind::io_error}));
    assert(!exhausted.create(42, 100)); // Retire rather than wrap to an old generation.
    assert(!exhausted.dispatch(last, {Kind::tick, 100}) && actions.closes == 7);

    Actions reverse_actions;
    Owner reverse(reverse_actions);
    const auto local_first = *reverse.create(9, 100);
    assert(reverse.dispatch(local_first, {Kind::connect_result}));
    assert(reverse.dispatch(local_first, {Kind::begin_drain, 50}));
    assert(reverse.inspect(local_first)->phase == Phase::write_closed);
    assert(reverse.dispatch(local_first, {Kind::peer_eof}));
    assert(reverse.last_reason() == Reason::graceful);
    assert(reverse_actions.shutdowns == 1 && reverse_actions.closes == 1);
}
} // namespace model

class Fd {
    int fd_;
public:
    explicit Fd(int fd) : fd_(fd) {
        if (fd < 0) throw std::system_error(errno, std::generic_category(), "socket");
    }
    Fd(const Fd&) = delete;
    Fd& operator=(const Fd&) = delete;
    ~Fd() { if (fd_ >= 0) static_cast<void>(::close(std::exchange(fd_, -1))); }
    int get() const noexcept { return fd_; }
};

void checked(int result, const char* operation) {
    if (result < 0) throw std::system_error(errno, std::generic_category(), operation);
}

// Real Linux syscalls: one nonblocking TCP connection to this process's loopback listener.
// No application messages, generation reuse, graceful drain, or failure injection here.
void loopback_connect_test() {
    Fd listener(::socket(AF_INET, SOCK_STREAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0));
    sockaddr_in address{};
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    address.sin_port = 0;
    checked(::bind(listener.get(), reinterpret_cast<const sockaddr*>(&address), sizeof(address)), "bind");
    checked(::listen(listener.get(), 1), "listen");
    socklen_t length = sizeof(address);
    checked(::getsockname(listener.get(), reinterpret_cast<sockaddr*>(&address), &length), "getsockname");
    Fd client(::socket(AF_INET, SOCK_STREAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0));
    const int result = ::connect(client.get(), reinterpret_cast<const sockaddr*>(&address), sizeof(address));
    if (result < 0) {
        if (errno != EINPROGRESS) throw std::system_error(errno, std::generic_category(), "connect");
        const auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(2);
        bool completion_hint = false;
        while (std::chrono::steady_clock::now() < deadline) {
            const auto remaining = std::chrono::ceil<std::chrono::milliseconds>(deadline - std::chrono::steady_clock::now());
            if (remaining.count() <= 0) break;
            pollfd event{client.get(), POLLOUT, 0};
            const int ready = ::poll(&event, 1, static_cast<int>(remaining.count()));
            if (ready < 0) {
                if (errno == EINTR) continue;
                throw std::system_error(errno, std::generic_category(), "poll");
            }
            if (event.revents & POLLNVAL) throw std::runtime_error("invalid client fd");
            if (ready > 0 && (event.revents & (POLLOUT | POLLERR | POLLHUP))) {
                completion_hint = true;
                break;
            }
        }
        if (!completion_hint) throw std::runtime_error("loopback connect deadline expired");
    }
    int error = -1;
    length = sizeof(error);
    checked(::getsockopt(client.get(), SOL_SOCKET, SO_ERROR, &error, &length), "getsockopt SO_ERROR");
    if (error != 0) throw std::system_error(error, std::generic_category(), "connect completion");
    assert(length == sizeof(error));
}

int main() {
    try {
        model::tests();
        loopback_connect_test();
        std::cout << "lifecycle checks passed; stale handles rejected; generation retired; SO_ERROR=0\n";
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
~~~~

### 面试问答

#### 应用的 draining 状态为什么不能直接等同于 TCP 的 FIN_WAIT？

draining 描述应用停止接收新输出、等待本地待发内容排空的阶段，此时可能还没有调用 shutdown。TCP 状态描述内核协议状态，二者不是同一套枚举。应用还可能有登录、认证、请求确认等阶段，需要单独定义转换条件。

#### 非阻塞 TCP connect 返回 EINPROGRESS 后，什么时候能进入 open？

等待连接完成相关就绪，再成功调用 getsockopt 读取 SOL_SOCKET 的 SO_ERROR，值为零才可确认连接成功。可写可能伴随失败，不能直接当作已连接。如果 connect 立即返回零，则已经完成；其他失败应走相应清理和重连策略。

#### 读到 EOF 后，应用为什么可能还需要保留连接对象？

对端关闭发送方向不自动禁止本端发送，协议可能允许最后一条响应。应用还可能持有待发字节、待确认任务或关闭计时器。本例先记录 read_eof，再按本地输出排空和写半关闭进度决定清理，不能仅凭读 EOF 销毁所有状态。

#### 本地输出队列为空，为什么不能宣称对端业务已经完成？

输出队列为空只说明应用待提交的字节已经被本地发送操作接受，不代表网络交付或对端业务执行。内核可能仍有缓冲，业务也可能尚未消费。需要协议层确认、请求标识和恢复规则，才能判定具体操作结果。

#### 文件描述符 42 为什么不能永久代表同一条连接？

fd 是进程当前打开资源表中的编号，关闭后可被新资源复用。旧事件或异步结果如果只保存 42，可能误操作新连接。应用应使用稳定槽位和代次，派发前验证当前对象身份，fd 只作为该对象持有的系统资源。

#### 指定单线程事件循环拥有连接，能解决哪些生命周期问题？

由同一个 owner 修改状态、执行 I/O 和关闭 fd，可让这些操作按事件顺序串行化，减少跨线程 close 与正在处理的回调互相冲突。其他线程只提交带身份的命令或拥有值的结果。不过陈旧事件和异步借用仍需检查，单线程不自动防止悬空引用。

#### getsockopt 返回零，是否就等价于 SO_ERROR 为零？

不等价。系统调用返回值表示读取选项本身成功与否，具体连接错误写入输出参数。必须先检查调用成功，再检查输出的错误码。SO_ERROR 还会读取并清除挂起错误，因此连接 owner 应统一检查并保存原因，避免多个回调分别读取造成误解。

#### 本例优雅关闭的转换条件是什么，何时拒绝新输出？

收到关闭请求后从 open 进入 draining，立即拒绝新输出但继续发送已接受内容。pending 归零后调用写半关闭，成功进入 write_closed，并等待 read_eof。两个方向都结束才按 graceful 清理；任一阶段也可被错误或截止时间终止。

#### 一批 epoll 事件中前面的回调关闭了后面事件的连接，应怎样处理？

后续事件必须再次验证对象是否仍存在、代次是否匹配，不能直接使用缓存的裸指针或 fd。移除内核关注项不等于清除了已返回到用户态的事件。关闭可先使逻辑身份失效，待当前借用结束再回收对象，后续命中旧身份的事件直接丢弃。

#### 模型为什么等 apply 返回后才 reset connection？

apply 正在使用对象的成员和引用，若处理中就销毁自己，后续访问可能悬空。本例先在对象内部记录 closed，返回 owner 后再清理 optional。真实系统若允许可重入回调，还应延迟回收或保证借用令牌的有效期，不能只复制这一行 reset。

#### 为什么重复关闭请求不能不断把截止时间改成现在加十秒？

这样每次请求都延长等待，缓慢或失效连接可能永远不退出。应记录绝对截止时间，重复请求保留原值或取更早值，使用单调时钟计算剩余等待。模型只在 tick 事件到达时检查，调度迟延仍会使实际清理晚于该时间。

#### 给 handle 加 uint64_t generation 后，代次回绕问题是否就不存在？

仍然存在。若计数绕回旧值而旧句柄仍可能到达，身份比较会再次通过。本例到最大代次时关闭后退休槽位，不再创建新对象。其他方案可以在证明所有旧引用已经排空后重建身份空间，但不能仅因位数很大就省略前提。

#### 工作线程计算结果稍后返回，怎样避免把它写入已重连的新会话？

任务携带稳定 Handle 和拥有的数据，完成后把命令投递回连接 owner，由 owner 重新校验槽位与代次并检查当前阶段。取消任务不保证已完成结果不会到达，旧 handle 仍要拒绝。任务若捕获原 Connection 的裸引用，generation 检查无法修复此前已经发生的悬空访问。

#### 关闭超时发生在部分请求字节发送后，业务应报告失败还是成功？

应分别记录传输关闭原因、已提交和未提交字节，以及业务结果是否已确认。仅凭部分发送或超时不能确定远端执行情况，通常应保留未知结果并按协议查询或恢复。重试要用请求标识、去重或会话序列规则，不能把连接 timeout 等同于订单未执行。

#### 怎样防止大量失败连接或长期 draining 耗尽资源？

限制并发连接尝试、每连接和全局待发预算，为连接建立及关闭设置截止，并定义超时后丢弃与清理策略。重连还需退避或速率限制，避免失败时形成密集重试。应统计各阶段占用、关闭原因和丢弃量，区分网络失败与事件循环处理不及时。

#### shared_ptr 保证 Connection 没被释放，是否足够防止陈旧任务写错连接？

只能解决部分内存存活问题。对象可能已经逻辑关闭，或者异步结果属于旧会话，即使内存存在也不应继续提交。还需检查代次、阶段和取消策略。引用计数也可能让已关闭对象被长期保留，应给异步任务和保留缓冲设置资源边界。

#### 如何验证两秒连接超时，避免把测试时间当作调度硬保证？

模型中注入绝对 tick，确定性检查截止前、截止点和重复请求，不靠 sleep 碰巧触发。真实非阻塞连接用单调时钟维护等待预算，EINTR 后按剩余时间重试。操作系统调度与定时粒度可能让实际返回更晚，需要分别记录配置截止和观测完成时间。

#### 本章 loopback connect 成功与模型测试分别证明了什么？

loopback 部分实际创建 TCP socket、发起非阻塞连接，并检查 SO_ERROR，只验证本机连接建立路径。模型验证应用排空、读 EOF 顺序、错误、截止、假 fd 复用和代次退休，不执行这些关闭动作的系统调用。两者都没有证明业务协议或全部内核竞态正确。

## epoll：LT vs ET

### 专题说明

#### 30 秒面试回答

epoll 报告 I/O 就绪，不是完整消息。LT 在持续就绪时可重复通知；ET 不能依赖新通知处理残留数据。通常用非阻塞 I/O 读写到 EAGAIN；若为公平性提前停下，须在用户态保留待处理连接。ET 不天然更快，还要正确处理短写、EOF 与连接生命周期。

#### 核心概念

| 概念      | 精确定义                      | 工程含义                   |
| --------- | ----------------------------- | -------------------------- |
| readiness | 现在尝试 I/O 可能无需阻塞     | 多线程竞争后仍可能 EAGAIN  |
| LT        | 持续就绪时可重复通知          | 可以分批读，但仍应非阻塞   |
| ET        | 就绪通知采用边沿触发语义      | 不要假设“一条消息一个事件” |
| EAGAIN    | 当前无法继续推进              | 不是连接断开               |
| EOF       | 对 stream socket，read 返回 0 | 处理半关闭并按协议决定收尾 |

EPOLLIN、EPOLLOUT 是不同的推进方向。TCP 分帧、半包/粘包属于应用协议解析层，不由 epoll 修复。

#### 原理深入

考虑没有并发读者、没有新写入的受控实验：对端先写入 6 字节，接收端收到事件后只读 3 字节。LT 再次等待会看到仍可读；ET 此时不能期待新的通知，剩余 3 字节可能长期滞留。下面的实验将这个条件固定，避免用含糊的“ET 永远只通知一次”解释。

生产循环应区分：正数表示推进；EINTR 重试；EAGAIN/EWOULDBLOCK 表示暂时耗尽；0 表示流结束；其他错误进入连接失败路径。收到 HUP 时也不能直接丢弃缓冲区，先处理可读字节，再收尾。

写侧先尝试发送，短写后保存偏移；到 EAGAIN 才订阅 EPOLLOUT，发送队列清空后取消写关注，否则通常可写的连接会产生无用唤醒。业务线程新加入待发数据时，需唤醒 reactor，不能只等待不存在的新写边沿。具体通知语义以 epoll 手册 为准。

#### 数据结构/系统内部实现

用户态可把连接组织为 `fd → Connection`，保存输入缓冲、解析偏移、输出队列、生命周期代数和 ready 标志。一个简化控制流是：

```text
epoll_wait → 合并到 ready queue → 按预算推进 I/O → 解析完整帧
                                  ├─ EAGAIN：移出 ready queue
                                  └─ 预算耗尽：保留，下轮继续
```

Linux 的 eventpoll 实现维护关注集合与就绪集合；内核内部结构是实现细节。不要把 epoll 简化成“所有操作 O(1)”：注册/删除、唤醒、多核竞争和返回 k 个事件都有成本。EPOLLONESHOT 会在通知后禁用该关注项，处理完需要 MOD 重新 arm；它不是自动的连接所有权或内存回收方案。

#### C++ runnable demo

Linux C++20，使用非阻塞 UNIX stream socketpair 排除外部网络噪声。它验证 LT/ET 的部分读取差异、drain 和 EOF，不实现 TCP 协议栈或生产 reactor。

```cpp include=examples/epoll-lt-et.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Werror -pthread examples/epoll-lt-et.cpp -o /tmp/epoll-demo
/tmp/epoll-demo
```

预期 LT 的第二次事件数为 1，ET 为 0；二者均读出剩余 def，并确认 EOF。在线沙箱可能限制 epoll/socketpair；遇到系统调用限制，应在 Linux 或 WSL 运行。

#### 高频追问

“每次 drain 到 EAGAIN 是否会饿死其他连接？”会，持续输入可能长期占住线程。以字节数、消息数或时间为预算，ET 提前停止时将连接留在应用 ready queue，直到耗尽才回到只依赖内核通知的状态。

“fd 关闭后被复用怎么办？”不要只按整数 fd 识别异步任务；事件关联连接 token/代数，校验生命周期，再访问对象。跨线程移交还需要同步协议，可接着学习 C++ memory model。

#### 容易答错的点

- ET 不等于非阻塞；EPOLLET 并不会设置 O_NONBLOCK。
- EAGAIN 不等于 EOF；对端半关闭也不一定代表本地不能继续发送。
- 多个消息可以合并成一次就绪通知，一次消息也可能要多次 read。
- 不能承诺 ET 比 LT 快一个固定倍数，更不能用连接总数推算尾延迟。
- ONESHOT 重新 arm 和已关闭对象的销毁必须纳入同一生命周期设计。

#### 性能分析

比较时保持消息大小分布、连接数、负载发生器和解析逻辑一致，记录 read/write/epoll_wait 次数、每轮事件数、每连接排队时间、吞吐、p50/p99/p99.9。分别测稀疏连接、热点连接和突发流量。负载发生器要记录计划发送时间与实际完成时间，避免系统阻塞时少发请求造成 coordinated omission。

预分配缓冲可以减少分配抖动，但不会消除内核唤醒、调度或协议解析的开销。这个 demo 证明语义，不提供 LT/ET 性能排名。

#### Quant/Low-Latency 场景

行情网关可能同时承载快照下载、增量数据和控制连接。热行情连接必须有处理预算；否则登录、心跳与重传请求会被延后。feed handler 还需要独立的 sequence gap 检测，即使 socket 一直可读也不能宣称订单簿有效。TCP 字节流解析完成后，再把事件交给 Order Book。

#### 相关专题

- C++ memory model：reactor 与业务线程发布数据。
- Order Book：从完整消息到确定性状态更新。
- 后续规划：TCP framing、io_uring completion、连接生命周期；未发布专题不生成空文章。

#### 分层面试题

下方题库每层 5 题，均为岗位知识推导题。先写答案，再展开参考要点；不能把这些题标成某交易公司的真题。

### 配套代码示例

文件：`epoll-lt-et.cpp`

~~~~cpp
#include <sys/epoll.h>
#include <sys/socket.h>
#include <unistd.h>
#include <cerrno>
#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string>

struct Fd {
    int value;
    explicit Fd(int fd) : value(fd) { if (fd < 0) throw std::runtime_error("fd creation failed"); }
    ~Fd() { if (value >= 0) ::close(value); }
    Fd(const Fd&) = delete;
    Fd& operator=(const Fd&) = delete;
};
void require(bool condition, const char* message) {
    if (!condition) throw std::runtime_error(message);
}
int wait_event(int epoll_fd, int timeout) {
    epoll_event event{};
    int count;
    do { count = ::epoll_wait(epoll_fd, &event, 1, timeout); } while (count < 0 && errno == EINTR);
    require(count >= 0, "epoll_wait failed");
    return count;
}
void demonstrate(bool edge) {
    int pair[2];
    require(::socketpair(AF_UNIX, SOCK_STREAM | SOCK_NONBLOCK, 0, pair) == 0, "socketpair failed");
    Fd reader(pair[0]), writer(pair[1]), ep(::epoll_create1(EPOLL_CLOEXEC));
    epoll_event event{};
    event.events = EPOLLIN | (edge ? static_cast<unsigned>(EPOLLET) : 0U);
    event.data.fd = reader.value;
    require(::epoll_ctl(ep.value, EPOLL_CTL_ADD, reader.value, &event) == 0, "epoll_ctl failed");
    require(::write(writer.value, "abcdef", 6) == 6, "write failed");
    require(wait_event(ep.value, 1000) == 1, "missing first event");
    char buffer[16];
    require(::read(reader.value, buffer, 3) == 3, "partial read failed");
    const int again = wait_event(ep.value, 0);
    require(again == (edge ? 0 : 1), "unexpected readiness in this controlled experiment");
    std::string remaining;
    for (;;) {
        const auto n = ::read(reader.value, buffer, sizeof(buffer));
        if (n > 0) { remaining.append(buffer, static_cast<std::size_t>(n)); continue; }
        if (n == 0) throw std::runtime_error("unexpected EOF before shutdown");
        if (errno == EINTR) continue;
        require(errno == EAGAIN || errno == EWOULDBLOCK, "read failed");
        break;
    }
    require(remaining == "def", "drain lost bytes");
    require(::shutdown(writer.value, SHUT_WR) == 0, "shutdown failed");
    require(wait_event(ep.value, 1000) == 1, "missing EOF readiness");
    require(::read(reader.value, buffer, sizeof(buffer)) == 0, "expected EOF");
    std::cout << (edge ? "ET" : "LT") << ": after partial read events=" << again
              << ", drained=" << remaining << ", EOF handled\n";
}
int main() {
    demonstrate(false);
    demonstrate(true);
}
~~~~

### 面试问答

#### LT 和 ET 最关键的区别是什么？

LT 在条件持续满足时可以重复报告；ET 不能依赖重复通知来处理残留数据。应结合非阻塞 I/O、耗尽或用户态待处理队列说明完整处理策略。

#### epoll 通知能保证 read 一定成功吗？

不能。通知与 read 之间可能有其他消费者读走数据，或状态发生变化。描述符使用非阻塞模式，依然处理 EAGAIN、EINTR、EOF 和错误。

#### EAGAIN 与 read 返回 0 如何区分？

对非阻塞 stream socket，EAGAIN 表示暂时无数据，保留连接；read 为 0 表示接收方向到达 EOF。是否继续发送或关闭由协议与半关闭策略决定。

#### EPOLLET 是否自动设置 O_NONBLOCK？

不会，事件通知方式与 fd 的阻塞属性是两个维度。创建 socket 时或通过 fcntl 设置非阻塞，并对所有 I/O 分支正确处理。

#### 一次 EPOLLIN 能对应几个应用消息？

没有固定对应关系。TCP 是字节流，应用缓冲可能包含半个、一个或多个消息，必须按协议长度字段或边界进行增量解析。

#### ET 只读一半后继续 epoll_wait 会怎样？

在没有新事件的受控条件下，剩余可读数据可能不再触发通知，处理停滞。继续非阻塞读取到 EAGAIN，或把连接保留在用户态 ready queue。

#### 如何避免 EPOLLOUT 形成忙循环？

有待发送数据时先尝试写，短写保存偏移，EAGAIN 后关注可写。队列排空后取消 EPOLLOUT，新数据入队应主动唤醒 reactor。

#### EPOLLONESHOT 能替代线程同步吗？

不能。它仅禁用一次通知后的关注项，需要 MOD 重新 arm。对象访问、工作移交、关闭以及重 arm 的顺序仍需所有权和同步协议。

#### 事件到达时发现 fd 已被复用怎么办？

使用连接 token 或 generation 校验事件归属，并保证校验前不解引用已回收对象。仅比较整数 fd 不够，异步任务需要取消或延迟回收策略。

#### 收到 HUP 时为什么不能立刻丢缓冲区？

HUP 可以与仍可读取的数据同时存在。先处理可读数据及完整协议消息，再识别 EOF 并执行连接收尾，避免丢掉最后一段响应。

#### 热行情连接持续有数据，ET 如何保证公平？

给每轮连接设置消息、字节或时间预算。耗尽预算但尚未到 EAGAIN 的连接留在用户态就绪队列，轮转服务其他连接后再继续。

#### 如何公平比较 LT 与 ET 的 p99？

控制协议、消息分布、CPU 绑定和连接负载，记录尾延迟与系统调用次数；负载生成器不能因服务停顿而降低发包量，否则出现 coordinated omission。

#### 多线程读取同一行情 socket 有什么风险？

读取竞争会打乱分帧状态和业务事件归属，即使每次 read 本身安全也不代表解析安全。常见方案是单 reactor 拥有流解析，按产品或任务转交完整事件。

#### epoll 返回很多事件时如何限制尾延迟？

批量可以摊薄系统调用，但需要限制单批耗时和单连接预算，并监测积压。极大批次可能提高吞吐却延迟心跳与订单控制消息。

#### 从 epoll 接收到行情到订单簿有效还缺什么？

还需协议解析、会话校验、序号连续性、去重和快照衔接。read 成功只说明收到字节，不说明业务数据完整；gap 时应标记簿无效并恢复。

## TCP framing：从字节流恢复消息边界

### 专题说明

#### 30 秒面试回答

TCP 提供有序字节流，应用需要自己定义消息边界。长度前缀协议要先收齐头部，按约定字节序解码并校验长度，再累计正文；一次输入可能完成多帧，也可能连头部都不完整。收发都按实际字节数推进，遇到 EAGAIN 保留状态。EOF 还要检查是否停在完整帧边界，不能把半条消息当作正常结束。

#### 核心概念

应用帧、TCP segment 和 `send/recv` 调用是三个不同层次。应用帧由协议定义；TCP 按自身机制传输字节；系统调用返回当前取得或接受的字节数。所谓“半包、粘包”通常描述应用帧被不同读取边界切开或合并，并不表示 TCP 交付了损坏的报文。RFC 9293 §2.2、§3.7 规定字节流服务并解释分段，PSH 也不是应用记录标记。

| 分帧方案 | 适用特点                   | 需要额外处理                     |
| -------- | -------------------------- | -------------------------------- |
| 固定长度 | 消息大小稳定，边界计算直接 | 可变长字段填充、格式版本演进     |
| 分隔符   | 文本协议便于检查和逐行处理 | 转义、跨输入分隔符、扫描上限     |
| 长度前缀 | 可变长二进制消息           | 字节序、长度含义、上限及头部分片 |

本例选择四字节大端无符号正文长度，长度不含头部，正文允许 0 到 16 字节，内容可包含零字节。这个很小的上限用于边界测试，不是实际交易协议的建议值。收发双方应根据正式格式约定长度、版本、消息类型与字段有效性；TCP 不会替应用解释这些内容。

#### 原理深入

##### 解析进度由消费的字节决定

`Decoder` 记录头部已收字节数、解出的长度、正文已收字节数和状态。未收齐四字节头部时不能推断完整长度；收齐后先检查上限，才允许正文写入有界数组。`frame_ready` 表示一帧完整，调用者用 `take()` 取出拥有值，解析器恢复到下一帧起点。

`feed()` 返回 `consumed`，避免把一次 `recv` 的所有字节都算成已处理。若输入含两帧，第一帧完成时立即停止，剩余后缀由调用者保留。已有待取帧时再调用 feed，结果为零消费和 `frame_ready`，形成一个明确的暂停点。下游处理完后继续同一后缀；不能把零消费当作应立即无限重试的信号。

##### 长度检查必须先于扩容和相加

网络字节序采用高位字节在前，转换函数见 byteorder(3)。本例将每个字节组合进 `uint32_t`，没有从任意接收地址解引用整数指针。另一种写法是用 `memcpy` 复制到整数对象，再调用 `ntohl`。

长度解码后立即拒绝大于 16 的值，包括 `0xffffffff`。解析器不根据输入长度动态分配，也不先计算未经检查的 `header + length`。编码测试夹具先约束正文长度，再检查 `needed > capacity - used`，避免先把加法做溢出。协议允许的最大长度、单连接缓冲预算和全局内存预算仍是不同约束，正式服务都需要定义。

##### EOF 需要经过解析状态判断

对本例非零长度的流读取，`recv == 0` 表示该接收方向结束；相关返回语义见 recv(2)。先处理完已读入并保留的字节，再调用 `finish()`：

- 位于新帧起点，没有残留头部：转为 `ended`。
- 已有部分头部，或头部完整但正文未收齐：转为 `failed`，记录 `truncated`。
- 已有完整待取帧：保留 `frame_ready`，取出该帧后转为 `ended`。

非法长度和截断都是本例的终止错误，之后 feed 消费零字节，不尝试在任意字节位置猜测下一条消息。若其他协议支持重新同步，需要规定标记、校验和恢复规则。错误发生前已经交付的完整帧也不能靠重置解析器撤销，业务事务边界应另行定义。

#### 数据结构/系统内部实现

解析器只存一帧正文和固定元数据，正文数组大小为 16。`Frame` 返回值拥有自己的数组，后续接收不会覆盖已经交付的数据。输入 `span` 则不拥有存储，调用者必须保留未消费后缀；异步交给下游前，要复制或建立明确的缓冲区所有权协议。

| 状态          | 可执行动作                   | 退出条件                    |
| ------------- | ---------------------------- | --------------------------- |
| `need_input`  | 累计头部或正文               | 完整帧、非法长度或 EOF      |
| `frame_ready` | `take()` 交付完整帧          | 取走后继续，或在 EOF 后结束 |
| `failed`      | 查询错误、关闭或重建连接状态 | 本例不提供恢复              |
| `ended`       | 不再接受该输入流的数据       | 新流应创建新解析器          |

发送侧使用 `offset` 记录已被本地发送操作接受的前缀。正返回才推进；`EINTR` 保持位置，`EAGAIN/EWOULDBLOCK` 暂停。错误分支及时保存 errno，其他系统调用不能覆盖本次错误原因。`flush` 每次最多尝试 16 次调用，持续中断或预算用尽时返回 `retry_later`，供调用者重新调度。依据见 send(2)。

fd 拥有者不可复制，移动构造转移编号。清理时先将自身置为无效再关闭一次；Linux 下失败的 close 不能盲目重试，否则可能关闭被复用的编号，见 close(2)。示例析构忽略关闭诊断，不代表生产系统不需记录清理错误。发送使用 `MSG_NOSIGNAL`，将断开的发送路径交给 EPIPE 错误处理，避免默认 SIGPIPE 动作终止整个进程。

#### C++ runnable demo

示例分成无 socket 的解析测试、脚本发送测试和 Linux socket 集成测试。`socketpair(AF_UNIX, SOCK_STREAM)` 创建本机双向流连接，接口见 socketpair(2) 和 unix(7)。它验证流式收发与解析器集成，没有运行 TCP 的拥塞、分段或 Nagle 实验。

```cpp include=examples/tcp-framing.cpp

```

```bash
g++ -std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror examples/tcp-framing.cpp -o /tmp/tcp-framing
/tmp/tcp-framing
g++ -std=c++20 -O1 -g -Wall -Wextra -Wpedantic -Werror -fno-omit-frame-pointer -fsanitize=address,undefined -fno-pie -no-pie examples/tcp-framing.cpp -o /tmp/tcp-framing-san
/tmp/tcp-framing-san
```

本机 WSL、GCC 13.3.0 的两种构建与运行均通过，输出为 `framing checks passed; split points=32; frames=3; half-close=ok`。测试依赖启用的 assert，编译时不要定义 `NDEBUG`。31 字节测试流包含正文长 3、0、16 的三帧。验证内容如下：

| 层次        | 验证输入或行为                                                  |
| ----------- | --------------------------------------------------------------- |
| 分片等价性  | 32 个单切分位置及逐字节喂入，输出与整段喂入相同                 |
| 格式边界    | 零长与 16 字节正文接受；长度 17 和 `0xffffffff` 拒绝            |
| EOF         | 第一帧所有 0 到 7 字节前缀，区分干净结束、截断和完整待取帧      |
| 容量        | 待取帧使后续 feed 零消费；64 字节编码缓冲不足时不追加           |
| 发送进度    | 脚本依次注入 EINTR、短写、EAGAIN，恢复后字节序列完全一致        |
| 实际 socket | 初始 EAGAIN、数据收发、单向 EOF、反向回复、EPIPE 不触发进程退出 |

socket 使用非阻塞模式，每次实际 send 最多提交 3 字节，recv 缓冲为 5 字节，仍只按返回值推进，不断言内核必须怎样组合。脚本才负责确定性制造短写与 EINTR。两段 socket 处理循环各设 1024 轮测试预算，耗尽便报告失败；没有在单线程中阻塞写满 socket 缓冲的路径。这个预算是测试退出条件，不是网络服务超时设计。

#### 高频追问

“改用 MSG_WAITALL 能省掉状态机吗？”它请求尽量满足指定读取长度，遇到信号、错误或断开仍可能返回不足，且调用者事先还要知道该读多少。它无法替代长度校验、EOF 截断判断和应用协议边界；本例用增量解析处理任意输入切分。

“收到 EOF 为什么还能发回复？”收发方向可以分别关闭。`shutdown(SHUT_WR)` 禁止该端继续发送，但保留接收方向，见 shutdown(2)。示例 A 发完后关闭写方向，B 读到 EOF，再向 A 回送一个确认字节；它只是验证反向通路，并非业务处理确认。TCP 的独立方向关闭见 RFC 9293 §3.6.1。

“为什么不在 EAGAIN 后立即循环直到成功？”此时需要对端消费、网络进展或新的数据到达，无限循环会占用线程。事件循环通常保留缓冲和进度，等待可读/可写条件后续做；每次工作量也要有预算。可写事件不保证整个应用帧一次发送完成，返回后仍须检查短写和 EAGAIN。

“解析器有了长度上限，资源控制是否足够？”还需要连接总量、输出积压、未消费输入和组帧时间限制。一个客户端可以持续发送合法长度的慢正文，占用状态而不完成消息；长度正确不表示业务语义有效或对端持续取得可接受的进展。

#### 容易答错的点

- 一次 send 对应一帧，只是调用方的提交方式；接收方不能据此假设一次 recv 恰好返回一帧。
- TCP_NODELAY 不会为流加入记录边界，PSH 也不能充当自定义协议分隔符。
- 应先检查长度再扩容和计算总大小，不能让超大字段先触发分配或溢出。
- `frame_ready` 的零消费表示需要取走输出；把后缀丢弃或反复原地 feed 都会破坏处理流程。
- 非阻塞无数据通常通过负返回和 errno 表示；非零长度流读取的零返回需要进入 EOF 处理。
- 成功 send 与收到 TCP ACK 都不能替代应用执行确认。重连重发需要协议定义去重和状态恢复。

#### 性能分析

本解析器按输入字节推进，不会每来一个字节就重扫已有正文；处理 N 字节的扫描工作为 `O(N)`。`take()` 复制固定正文数组，若把上限推广为 M，单次交付的数组复制成本为 `O(M)`，解析器空间为 `O(M)`。这份教学实现没有零拷贝承诺，帧数量很多或最大帧很大时应重新评估复制策略。

测试性能前分别定义纯解析、系统调用和从消息到达到业务完成的计时范围。控制正文大小分布、输入切分、并发连接、负载速率及下游处理速度，记录吞吐、p50/p99/p99.9、积压字节和 EAGAIN 次数。短消息大量逐次发送与批量发送会改变调用开销和等待时间；减少调用次数不必然降低端到端尾延迟。

真实 TCP 参数实验应使用 TCP socket，保存拓扑、内核、编译器及发送节奏。TCP_NODELAY 等选项可能改变发送行为，但不能从本例 AF_UNIX 结果得出效果。对照测试还要说明是否使用闭环请求、是否把暂停生产期间的需求排除在样本之外。本章只有功能与边界验证，没有性能数字。

#### Quant/Low-Latency 场景

交易网关从 TCP 会话接收订单或回报时，framing 层先恢复完整记录，再交给类型与字段校验。完整帧不等于合法订单，更不表示已执行。若本地发送已经完成却未收到业务确认便断线，请求可能尚未处理，也可能已经处理；重连策略需要请求标识、确认、查询或去重机制，不能只依赖发送 offset。

解析后向下游队列提交失败时，保留完整帧和未消费字节，按预算暂停继续读取。恢复时应显式调度剩余工作；ET 事件循环如果因本地背压提前停读，不能只等下一次新边沿。各层的高低水位、最大待发和待处理字节、取消清理应共用清楚的连接状态。

向下游传递接收缓冲的 span 可以省一次复制，但下次 recv、缓冲压缩或连接关闭都可能结束它的有效期。应保留底层内存直到最后一个使用者归还，或者转换成拥有值。评估时同时记录复制成本和被慢消费者占用的内存，避免以“零拷贝”掩盖无界积压。

#### 相关专题

- epoll：LT vs ET：把解析进度和背压接入可读、可写事件处理。
- SPSC 队列：下游满时保留消息，并明确何时恢复消费。
- RAII 与异常安全：连接和缓冲的拥有者如何在错误路径释放资源。

#### 分层面试题

L1 从字节流、消息边界和返回值开始；L2 跟踪长度、消费偏移、EOF 与错误状态；L3 把解析器放回连接预算、下游背压和业务恢复中。题目中的协议格式属于本例，评审实际系统时应先核对所用协议的长度与关闭定义。

### 配套代码示例

文件：`tcp-framing.cpp`

~~~~cpp
#include <algorithm>
#include <array>
#include <cassert>
#include <cerrno>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <optional>
#include <span>
#include <stdexcept>
#include <system_error>
#include <utility>
#include <sys/socket.h>
#include <unistd.h>

using Byte = std::uint8_t;
constexpr std::size_t max_body = 16;
struct Frame {
    std::array<Byte, max_body> bytes{};
    std::size_t size = 0;
    bool operator==(const Frame&) const = default;
};
enum class Status { need_input, frame_ready, failed, ended };
enum class ParseError { none, oversized, truncated };
struct FeedResult { std::size_t consumed; Status status; };

// Four-byte big-endian body length, 0..16 bytes. At most one ready frame.
class Decoder {
    std::uint32_t length_ = 0;
    std::size_t header_bytes_ = 0;
    Frame frame_{};
    Status status_ = Status::need_input;
    ParseError error_ = ParseError::none;
    bool eof_ = false;
public:
    FeedResult feed(std::span<const Byte> input) noexcept {
        if (status_ != Status::need_input) return {0, status_};
        std::size_t used = 0;
        while (used < input.size()) {
            if (header_bytes_ < 4) {
                length_ = (length_ << 8) | input[used++];
                if (++header_bytes_ != 4) continue;
                if (length_ > max_body) {
                    error_ = ParseError::oversized;
                    status_ = Status::failed;
                    break;
                }
                if (length_ == 0) {
                    status_ = Status::frame_ready;
                    break;
                }
            } else {
                frame_.bytes[frame_.size++] = input[used++];
                if (frame_.size == length_) {
                    status_ = Status::frame_ready;
                    break;
                }
            }
        }
        return {used, status_};
    }

    std::optional<Frame> take() noexcept {
        if (status_ != Status::frame_ready) return std::nullopt;
        Frame result = frame_;
        frame_ = {};
        length_ = 0;
        header_bytes_ = 0;
        status_ = eof_ ? Status::ended : Status::need_input;
        return result;
    }

    // Call only after all bytes returned by recv have been fed and consumed.
    Status finish() noexcept {
        eof_ = true;
        if (status_ == Status::failed || status_ == Status::ended ||
            status_ == Status::frame_ready) return status_;
        if (header_bytes_ != 0) {
            error_ = ParseError::truncated;
            status_ = Status::failed;
        } else status_ = Status::ended;
        return status_;
    }
    ParseError error() const noexcept { return error_; }
};

struct Wire {
    std::array<Byte, 64> bytes{};
    std::size_t size = 0;
    std::span<const Byte> view() const noexcept { return {bytes.data(), size}; }
    bool append(std::span<const Byte> body) noexcept {
        if (body.size() > max_body) return false;
        const auto needed = 4 + body.size(); // body was bounded before addition.
        if (needed > bytes.size() - size) return false;
        const auto length = static_cast<std::uint32_t>(body.size());
        for (unsigned shift : {24U, 16U, 8U, 0U})
            bytes[size++] = static_cast<Byte>((length >> shift) & 0xffU);
        for (Byte byte : body) bytes[size++] = byte;
        return true;
    }
};

struct Frames {
    std::array<Frame, 4> values{};
    std::size_t size = 0;
    void add(const Frame& frame) { assert(size < values.size()); values[size++] = frame; }
    bool operator==(const Frames&) const = default;
};

void feed_all(Decoder& decoder, std::span<const Byte> bytes, Frames& output) {
    while (!bytes.empty()) {
        const auto result = decoder.feed(bytes);
        assert(result.status != Status::failed && result.status != Status::ended);
        bytes = bytes.subspan(result.consumed);
        if (result.status == Status::frame_ready) output.add(*decoder.take());
        else assert(result.consumed != 0);
    }
}

Wire test_wire() {
    Wire wire;
    const std::array<Byte, 3> small{0x41, 0x00, 0xff};
    std::array<Byte, max_body> large{};
    for (std::size_t i = 0; i < large.size(); ++i) large[i] = static_cast<Byte>(i);
    const bool a = wire.append(small);
    const bool b = wire.append({});
    const bool c = wire.append(large);
    assert(a && b && c && wire.size == 31);
    return wire;
}

Frames parser_tests(const Wire& wire) {
    Decoder baseline;
    Frames expected;
    feed_all(baseline, wire.view(), expected);
    assert(baseline.finish() == Status::ended && expected.size == 3);
    assert(expected.values[0].size == 3 && expected.values[0].bytes[1] == 0);
    assert(expected.values[1].size == 0 && expected.values[2].size == max_body);
    for (std::size_t split = 0; split <= wire.size; ++split) {
        Decoder decoder;
        Frames actual;
        feed_all(decoder, wire.view().first(split), actual);
        feed_all(decoder, wire.view().subspan(split), actual);
        assert(actual == expected && decoder.finish() == Status::ended);
    }
    Decoder bytewise;
    Frames bytewise_output;
    for (std::size_t i = 0; i < wire.size; ++i)
        feed_all(bytewise, wire.view().subspan(i, 1), bytewise_output);
    assert(bytewise_output == expected && bytewise.finish() == Status::ended);

    Decoder held;
    const auto first = held.feed(wire.view());
    assert(first.status == Status::frame_ready && first.consumed == 7);
    const auto remaining = wire.view().subspan(first.consumed);
    const auto blocked = held.feed(remaining);
    assert(blocked.consumed == 0 && blocked.status == Status::frame_ready);
    assert(*held.take() == expected.values[0]);
    Frames rest;
    feed_all(held, remaining, rest);
    assert(rest.size == 2 && held.finish() == Status::ended);

    for (const auto bad : {std::array<Byte, 4>{0, 0, 0, 17},
                           std::array<Byte, 4>{0xff, 0xff, 0xff, 0xff}}) {
        Decoder decoder;
        const auto result = decoder.feed(bad);
        assert(result.consumed == 4 && result.status == Status::failed);
        assert(decoder.error() == ParseError::oversized);
        assert(decoder.feed(wire.view()).consumed == 0);
        assert(decoder.finish() == Status::failed);
    }
    for (std::size_t prefix = 0; prefix <= 7; ++prefix) {
        Decoder decoder;
        const auto result = decoder.feed(wire.view().first(prefix));
        assert(result.consumed == prefix);
        if (prefix == 0) assert(decoder.finish() == Status::ended);
        else if (prefix == 7) {
            assert(decoder.finish() == Status::frame_ready);
            assert(*decoder.take() == expected.values[0]);
            assert(decoder.finish() == Status::ended);
        } else {
            assert(decoder.finish() == Status::failed);
            assert(decoder.error() == ParseError::truncated);
        }
        assert(decoder.feed(wire.view()).consumed == 0);
    }
    Wire bounded;
    std::array<Byte, max_body> full{};
    for (int i = 0; i < 3; ++i) { const bool ok = bounded.append(full); assert(ok); }
    const bool overflow = bounded.append(full);
    const std::array<Byte, max_body + 1> too_large{};
    const bool invalid = bounded.append(too_large);
    assert(!overflow && !invalid && bounded.size == 60);
    return expected;
}

struct IoResult { ssize_t count; int error; };
enum class WriteState { complete, would_block, retry_later, failed };
struct WriteResult { WriteState state; int error = 0; };
bool would_block(int error) noexcept { return error == EAGAIN || error == EWOULDBLOCK; }

template <class Send>
WriteResult flush(std::span<const Byte> bytes, std::size_t& offset, Send send) {
    assert(offset <= bytes.size());
    for (unsigned attempt = 0; offset < bytes.size() && attempt < 16; ++attempt) {
        const auto result = send(bytes.subspan(offset));
        if (result.count > 0) {
            const auto sent = static_cast<std::size_t>(result.count);
            if (sent > bytes.size() - offset) return {WriteState::failed, EIO};
            offset += sent;
        } else if (result.count == 0) return {WriteState::failed, EIO};
        else if (result.error == EINTR) continue;
        else if (would_block(result.error)) return {WriteState::would_block};
        else return {WriteState::failed, result.error};
    }
    return {offset == bytes.size() ? WriteState::complete : WriteState::retry_later};
}

void scripted_send_test() {
    const std::array<Byte, 6> bytes{1, 2, 3, 4, 5, 6};
    const std::array<IoResult, 5> script{{{-1, EINTR}, {2, 0}, {-1, EAGAIN}, {1, 0}, {3, 0}}};
    std::array<Byte, 6> written{};
    std::size_t step = 0, copied = 0, offset = 0;
    auto send = [&](std::span<const Byte> input) {
        assert(step < script.size());
        const auto result = script[step++];
        if (result.count > 0) {
            const auto n = static_cast<std::size_t>(result.count);
            assert(n <= input.size() && n <= written.size() - copied);
            std::copy_n(input.begin(), n, written.begin() + static_cast<std::ptrdiff_t>(copied));
            copied += n;
        }
        return result;
    };
    assert(flush(bytes, offset, send).state == WriteState::would_block && offset == 2);
    assert(flush(bytes, offset, send).state == WriteState::complete && written == bytes);
    offset = 0;
    assert(flush(bytes, offset, [](auto) { return IoResult{-1, EINTR}; }).state == WriteState::retry_later);
    assert(offset == 0);
    assert(flush(bytes, offset, [](auto) { return IoResult{0, 0}; }).state == WriteState::failed);
}

class Fd {
    int fd_ = -1;
public:
    explicit Fd(int fd) noexcept : fd_(fd) {}
    Fd(const Fd&) = delete;
    Fd& operator=(const Fd&) = delete;
    Fd(Fd&& other) noexcept : fd_(std::exchange(other.fd_, -1)) {}
    Fd& operator=(Fd&&) = delete;
    ~Fd() { reset(); }
    int get() const noexcept { return fd_; }
    void reset() noexcept {
        const int old = std::exchange(fd_, -1);
        if (old >= 0) static_cast<void>(::close(old)); // Linux: do not retry close.
    }
};

std::array<Fd, 2> socket_pair() {
    int descriptors[2];
    if (::socketpair(AF_UNIX, SOCK_STREAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0, descriptors) < 0)
        throw std::system_error(errno, std::generic_category(), "socketpair");
    return {Fd(descriptors[0]), Fd(descriptors[1])};
}

IoResult send_some(int fd, std::span<const Byte> bytes) {
    const auto count = ::send(fd, bytes.data(), std::min(bytes.size(), std::size_t{3}), MSG_NOSIGNAL);
    return {count, count < 0 ? errno : 0};
}
IoResult recv_some(int fd, std::span<Byte> bytes) {
    assert(!bytes.empty());
    const auto count = ::recv(fd, bytes.data(), bytes.size(), 0);
    return {count, count < 0 ? errno : 0};
}

void socket_test(const Wire& wire, const Frames& expected) {
    auto sockets = socket_pair();
    std::array<Byte, 5> buffer{};
    const auto empty = recv_some(sockets[1].get(), buffer);
    assert(empty.count == -1 && would_block(empty.error));
    Decoder decoder;
    Frames actual;
    std::size_t offset = 0;
    bool shutdown_sent = false, eof = false;
    // Nonblocking calls and a finite test budget prevent a stalled demo.
    for (unsigned turn = 0; turn < 1024 && !eof; ++turn) {
        const auto result = flush(wire.view(), offset, [&](auto bytes) {
            return send_some(sockets[0].get(), bytes);
        });
        if (result.state == WriteState::failed)
            throw std::system_error(result.error, std::generic_category(), "send");
        if (result.state == WriteState::complete && !shutdown_sent) {
            if (::shutdown(sockets[0].get(), SHUT_WR) < 0)
                throw std::system_error(errno, std::generic_category(), "shutdown");
            shutdown_sent = true;
        }
        const auto received = recv_some(sockets[1].get(), buffer);
        if (received.count > 0)
            feed_all(decoder, std::span(buffer).first(static_cast<std::size_t>(received.count)), actual);
        else if (received.count == 0) eof = true;
        else if (received.error != EINTR && !would_block(received.error))
            throw std::system_error(received.error, std::generic_category(), "recv");
    }
    if (!eof) throw std::runtime_error("socket test exhausted progress budget");
    assert(shutdown_sent && offset == wire.size && actual == expected);
    assert(decoder.finish() == Status::ended);

    // Receiving EOF in one direction does not disable the reverse direction.
    const std::array<Byte, 1> ack{0x7f};
    offset = 0;
    bool got_ack = false;
    for (unsigned turn = 0; turn < 1024 && !got_ack; ++turn) {
        const auto result = flush(ack, offset, [&](auto bytes) { return send_some(sockets[1].get(), bytes); });
        if (result.state == WriteState::failed)
            throw std::system_error(result.error, std::generic_category(), "reverse send");
        const auto received = recv_some(sockets[0].get(), buffer);
        if (received.count > 0) { assert(received.count == 1 && buffer[0] == ack[0]); got_ack = true; }
        else if (received.count == 0) throw std::runtime_error("unexpected reverse EOF");
        else if (received.error != EINTR && !would_block(received.error))
            throw std::system_error(received.error, std::generic_category(), "reverse recv");
    }
    if (!got_ack) throw std::runtime_error("reverse test exhausted progress budget");

    auto broken = socket_pair();
    broken[1].reset();
    const auto result = send_some(broken[0].get(), ack);
    assert(result.count == -1 && result.error == EPIPE); // MSG_NOSIGNAL keeps the process alive.
}

int main() {
    try {
        const auto wire = test_wire();
        const auto expected = parser_tests(wire);
        scripted_send_test();
        socket_test(wire, expected);
        std::cout << "framing checks passed; split points=32; frames=3; half-close=ok\n";
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
~~~~

### 面试问答

#### 发送端连续调用两次 send，接收端能否用两次 recv 恢复消息？

不能按调用次数对应。TCP 提供有序字节流，一次接收可能只拿到部分头部，也可能包含多个应用帧。接收端应依据应用协议恢复边界，保存未完成状态并循环提取完整帧，不把系统调用返回边界当作消息边界。

#### 固定长度、分隔符和长度前缀分帧各适合什么条件？

固定长度适合结构稳定且大小一致的记录，但可变数据容易浪费空间。分隔符便于文本流处理，却需要转义、扫描及最大长度限制。长度前缀适合二进制可变长记录，必须约定字节序、长度含义和上限，并处理头部本身分片。

#### 本例四字节长度字段包含头部吗，长度零是否合法？

长度只计算正文，头部另外占四字节；零长正文合法，所以四个零字节就是一帧。正文上限为 16 字节。这些是本教学协议的选择，不是 TCP 的规定，通信双方必须共享同一份格式定义。

#### 为什么不能把收到的四个字节直接转成 uint32_t 指针解引用？

输入位置可能未对齐，也可能不满足相应对象访问规则，而且本机字节序未必是网络字节序。可以逐字节组装无符号值，或复制到合适的整数对象后使用 ntohl。本例逐字节按高位在前组装，不进行未对齐类型访问。

#### recv 返回零和返回 EAGAIN 分别说明什么？

对请求长度大于零的流 socket，零通常表示对端有序关闭了发送方向且该方向数据已读尽。EAGAIN 或 EWOULDBLOCK 表示当前无法立即读取，后续仍可能有数据。零长度读取也可能返回零，所以不能脱离调用参数和 socket 类型判断 EOF。

#### send 返回正数，能否证明对端已处理了完整业务消息？

不能。返回值只让应用知道这次本地发送操作接受了多少字节，可能少于请求长度；对端应用处理还需要业务确认。调用方应累计偏移，保留未发后缀及其存储寿命，不因一次正返回就丢弃整条消息。

#### 长度字段宣称有 0xffffffff 字节时，解析器应按什么顺序处理？

先完整解码到能容纳字段的无符号类型，立即与协议上限及本地预算比较，再转换类型、计算总长度或分配。本例在收齐四字节后拒绝大于 16 的长度，不申请相应内存。若一般实现要相加，应先用减法形式检查剩余容量，防止先溢出再校验。

#### feed 为什么要返回 consumed，已有完整帧时为什么可能消费零字节？

一次输入可以包含多帧，解析器只保留一个待取帧，后缀仍属于调用者。已有完整帧未取走时再次 feed 返回零消费和 frame_ready，防止覆盖输出。调用者先处理或转移该帧，再从原输入的 consumed 偏移继续，不能丢弃未消费字节。

#### 收到 EOF 时，怎样区分干净结束、截断头部和截断正文？

先处理完已经接收并保留的字节，再结束解析器。位于新帧起点可结束；已有一至三字节头部，或完整头部声明的正文尚未收齐，都报截断。若完整帧尚未被取走，应允许交付该帧后结束，不能因为 EOF 清空有效输出。

#### 发送中经历短写、EINTR、EAGAIN，offset 怎样推进才不会重复发送？

只有返回正字节数才增加 offset。返回负值且 errno 为 EINTR 时保留偏移，可在预算内重试；EAGAIN 或 EWOULDBLOCK 时暂停并等待可写机会。恢复时发送剩余后缀，不能从帧开头重发；每轮还要控制工作量，避免一个连接独占事件循环。

#### 为什么示例的 close 不像 send 遇到 EINTR 那样重试？

示例限定 Linux，close 发生错误时 fd 通常已被释放，重复关闭同一个整数可能误关后来复用该编号的描述符。RAII 拥有者先清空自身 fd，再只关闭一次。关闭错误可用于诊断，但跨系统实现不能不看平台规定就复制这个策略。

#### 解析器的容量不足与非法长度，为什么不应归成同一种错误？

长度超过协议允许上限意味着输入不合法，本例进入不可恢复的 failed 状态。一个合法完整帧尚未取走则是下游消费能力不足，解析器暂停消费后续字节，取帧后可以继续。混在一起会把正常背压误判为协议错误，或为非法输入无限扩容。

#### 一个连接持续发送合法长度但很慢的正文，怎样限制资源占用？

最大帧长只能限制单帧存储，还应限制连接数、全局与每连接缓冲预算，并给组帧设置符合业务的完成期限或最低进度要求。事件循环需能取消并清理半帧状态。规则要与合法大消息和网络抖动兼容，不能仅靠 socket 是否仍连接判断健康。

#### 下游 SPSC 队列满时，网络解析线程怎样处理已完成帧和未消费字节？

保留已完成帧及接收缓冲的未消费后缀，暂停继续读取或按有界策略转移，不得覆盖或丢弃。下游恢复后需要显式安排处理，尤其 ET 模式不能只等待一个可能不再出现的新边沿。应把停读、恢复和最大积压纳入同一个连接状态机。

#### 如何确定性测试分帧，避免只验证本机一次 recv 的巧合边界？

把解析器与 socket 分开，固定同一串合法字节，枚举切分位置并逐字节喂入，核对输出帧不变。再覆盖非法长度、零长、最大长度、各截断位置和输出容量耗尽。I/O 层用可控返回脚本验证短写和错误恢复，真实 socket 测试补充系统集成。

#### socketpair 测试通过，为什么还不能回答 TCP_NODELAY 是否降低了延迟？

AF_UNIX 的 SOCK_STREAM 可以验证流读写和解析器集成，但没有运行 TCP 协议栈的分段、拥塞或 Nagle 机制。评估 TCP_NODELAY 要用真实 TCP 连接，控制报文大小、发送节奏、拓扑和负载，记录端到端分布及系统调用行为，本例没有这类测量。

#### 交易请求的 send 已完成但连接随后断开，重连后能否直接重发？

本地发送完成不说明对端应用是否已执行，也不能从断线判断一定未执行。重试需要协议定义请求标识、业务确认、去重或状态查询，并明确会话与序列范围。分帧只能恢复字节中的记录边界，不能提供跨重连的恰好一次业务语义。

#### 零拷贝地向下游传 span 有哪些额外生命周期要求？

span 不拥有接收缓冲，后续 recv、压缩缓冲或连接清理都可能使它失效。必须延长底层存储寿命并阻止覆盖，或使用引用计数块、显式归还协议，也可在边界复制成拥有值。要同时测量复制成本、保留内存量与下游背压，不能仅统计少了一次复制。
