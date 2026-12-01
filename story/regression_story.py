"""课堂数据版的回归几何图序。

默认画出两组：手机·睡眠·抑郁，锻炼·睡眠·抑郁。
图序与原来的几何示例相同：点云、平面、固定睡眠的切线、两根残差、偏相关、半偏。
"""
from pathlib import Path
import json
import math
import re
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager

root = Path(__file__).resolve().parent
text = (root.parent / "multiple" / "data.js").read_text(encoding="utf-8")
CLASS = json.loads(re.search(r"const CLASS = (\{.*?\});", text, re.S).group(1))

for name in ("Microsoft YaHei", "WenQuanYi Micro Hei", "Noto Sans CJK SC"):
    if any(name in f.name for f in font_manager.fontManager.ttflist):
        plt.rcParams["font.family"] = name
        break
plt.rcParams.update({
    "axes.unicode_minus": False,
    "font.size": 15,
    "axes.labelsize": 18,
    "axes.titlesize": 16,
    "xtick.labelsize": 14,
    "ytick.labelsize": 14,
    "axes.spines.top": False,
    "axes.spines.right": False,
})

blue, orange, pale = "#285978", "#c75421", "#82bdd0"
ink = "#1e293b"
cut_colors = ["#117888", "#a23d32", "#6c4696"]


def log_gamma(x):
    c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
         -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
         1.5056327351493116e-7]
    if x < 0.5:
        return math.log(math.pi / math.sin(math.pi * x)) - log_gamma(1 - x)
    x -= 1
    a = c[0]
    t = x + 7.5
    for i in range(1, 9):
        a += c[i] / (x + i)
    return 0.5 * math.log(2 * math.pi) + (x + 0.5) * math.log(t) - t + math.log(a)


def betacf(a, b, x):
    maxit, eps, fpmin = 200, 1e-14, 1e-300
    qab, qap, qam = a + b, a + 1, a - 1
    c = 1.0
    d = 1.0 - qab * x / qap
    if abs(d) < fpmin:
        d = fpmin
    d = 1.0 / d
    h = d
    for m in range(1, maxit + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin:
            d = fpmin
        c = 1.0 + aa / c
        if abs(c) < fpmin:
            c = fpmin
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < eps:
            break
    return h


def ibeta(x, a, b):
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    lbt = log_gamma(a + b) - log_gamma(a) - log_gamma(b) + a * math.log(x) + b * math.log(1 - x)
    if x < (a + 1) / (a + b + 2):
        return math.exp(lbt) * betacf(a, b, x) / a
    return 1 - math.exp(lbt) * betacf(b, a, 1 - x) / b


def p_t(t, df):
    if not math.isfinite(t):
        return 0.0
    return ibeta(df / (df + t * t), df / 2, 0.5)


def p_f(f, d1, d2):
    if f <= 0:
        return 1.0
    return ibeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2)


def infer(target, *inputs):
    design = np.column_stack((np.ones(len(target)), *inputs))
    coef = np.linalg.lstsq(design, target, rcond=None)[0]
    resid = target - design @ coef
    df = len(target) - design.shape[1]
    sigma2 = np.sum(resid ** 2) / df
    se = np.sqrt(np.diag(np.linalg.inv(design.T @ design)) * sigma2)
    p = np.array([p_t(tv, df) for tv in coef / se])
    sst = np.sum((target - target.mean()) ** 2)
    r2 = 1 - np.sum(resid ** 2) / sst
    k = design.shape[1] - 1
    f = (r2 / k) / ((1 - r2) / df)
    return coef, p, r2, df, f, p_f(f, k, df)


def fp(p):
    return "p < .001" if p < 0.001 else "p = " + f"{p:.3f}".lstrip("0")


def judged(p):
    return "显著" if p < 0.05 else "不显著"


def signed(b0, terms):
    text = f"{b0:.3f}"
    for b, name in terms:
        text += (" − " if b < 0 else " + ") + f"{abs(b):.3f} {name}"
    return text


def fit(target, *inputs):
    design = np.column_stack((np.ones_like(target), *inputs))
    coef = np.linalg.lstsq(design, target, rcond=None)[0]
    return coef, design @ coef


def story(folder, x, y, z, xl, yl, zl, slices, p):
    out = root / "figures" / folder
    out.mkdir(parents=True, exist_ok=True)
    x, y, z = map(np.asarray, (x, y, z))
    x = x.astype(float)
    y = y.astype(float)
    z = z.astype(float)

    (b0, bx, by), zh = fit(z, x, y)
    (cx, dx), x_y = fit(x, y)
    (cz, dz), z_y = fit(z, y)
    (cm, dm), _ = fit(z, x)
    u, v = x - x_y, z - z_y
    (resid_intercept, slope), _ = fit(v, u)
    r = np.corrcoef(u, v)[0, 1]
    assert np.isclose(slope, bx)
    n = len(x)
    _, full_p, r2, df_full, f_full, p_full = infer(z, x, y)
    _, simple_p, _, _, _, _ = infer(z, x)
    _, _, r2_y, _, _, _ = infer(z, y)
    delta = r2 - r2_y
    assert np.isclose(full_p[1], p_t(r * math.sqrt((n - 3) / (1 - r * r)), n - 3))

    tx = np.linspace(x.min(), x.max(), 40)
    X, Y = np.meshgrid(tx, np.linspace(y.min(), y.max(), 36))
    Z = b0 + bx * X + by * Y
    zlim = (min(z.min(), Z.min()) - 0.6, max(z.max(), Z.max()) + 0.8)
    xlim = (x.min() - 0.4, x.max() + 0.4)
    ylim = (y.min() - 0.4, y.max() + 0.4)

    def save(fig, number):
        fig.savefig(out / f"regression_story_{number:02}.png", dpi=150, facecolor="white")
        plt.close(fig)

    def cloud(ax, plane=False):
        ax.scatter(x, y, z, c=blue, s=36, alpha=0.72, depthshade=False)
        if plane:
            ax.plot_surface(X, Y, Z, color=pale, alpha=0.28, shade=False)
        ax.scatter(x[p], y[p], z[p], s=160, c=orange, edgecolor="white", linewidth=0.8, depthshade=False)
        ax.text(x[p], y[p], z[p] + 0.06 * (zlim[1] - zlim[0]), "P", color=orange, weight="bold", fontsize=16)
        ax.set(xlabel=xl, ylabel=yl, zlabel=zl, xlim=xlim, ylim=ylim, zlim=zlim)
        ax.view_init(elev=24, azim=-59)
        ax.set_proj_type("ortho")
        ax.tick_params(labelsize=12)

    for step, title in [(1, "原始三维点云"), (2, "多重回归平面与沿竖直方向的残差")]:
        fig = plt.figure(figsize=(7.2, 5.6), layout="constrained")
        ax = fig.add_subplot(projection="3d")
        cloud(ax, plane=step == 2)
        if step == 2:
            for i in range(len(x)):
                ax.plot([x[i]] * 2, [y[i]] * 2, [zh[i], z[i]],
                        c=orange if i == p else blue, lw=2.6 if i == p else 0.7,
                        alpha=1 if i == p else 0.22)
            ax.scatter(x[p], y[p], zh[p], c=orange, marker="x", s=80)
            ax.set_title(
                f"{zl} = b0 + b1 {xl} + b2 {yl}\n"
                f"= {signed(b0, [(bx, xl), (by, yl)])}\n"
                f"R² = {r2:.3f}，F(2, {df_full}) = {f_full:.2f}，{fp(p_full)}，{judged(p_full)}\n"
                f"b1 = {bx:.3f}，{fp(full_p[1])}，{judged(full_p[1])}；"
                f"b2 = {by:.3f}，{fp(full_p[2])}，{judged(full_p[2])}",
                fontsize=13, color=ink,
            )
        fig.suptitle(title, fontsize=20)
        save(fig, step)

    def highlight(ax, a, b, label="P", offset=(8, -18)):
        ax.scatter(a, b, c=orange, s=120, edgecolor="white", zorder=6)
        ax.annotate(label, (a, b), xytext=offset, textcoords="offset points",
                    color=orange, weight="bold", fontsize=15, zorder=7)

    fig = plt.figure(figsize=(13.2, 5.8), layout="constrained")
    fig.get_layout_engine().set(w_pad=0.4, wspace=0.08)
    ax = fig.add_subplot(121, projection="3d")
    side = fig.add_subplot(122)
    cloud(ax, plane=True)
    wall_x, wall_z = np.meshgrid(xlim, zlim)
    ax.plot_surface(wall_x, np.full_like(wall_x, y.min()), wall_z, color=cut_colors[1], alpha=0.10, shade=False)
    side.scatter(x, z, s=42, c=blue, alpha=0.35)
    side.plot(tx, cm + dm * tx, "--", c=blue, lw=2,
              label=f"只用{xl}  b = {dm:.3f}，{fp(simple_p[1])}，{judged(simple_p[1])}")
    for k, color in zip(slices, cut_colors):
        line = b0 + bx * tx + by * k
        ax.plot(tx, np.full_like(tx, k), line, c=color, lw=2.8)
        side.plot(tx, line, c=color, lw=2.6, label=f"{yl} = {k:g}")
    highlight(side, x[p], z[p], f"P 的{yl} = {y[p]:.0f}" if abs(y[p] - round(y[p])) < 0.05 else f"P 的{yl} = {y[p]:.2f}")
    ax.set_title(f"固定{yl}，取平面上的交线")
    side.set(xlabel=xl, ylabel=zl, ylim=zlim, xlim=xlim,
             title=f"固定{yl}：斜率都是 b1 = {bx:.3f}\n{fp(full_p[1])}，{judged(full_p[1])}")
    side.legend(loc="upper left", bbox_to_anchor=(0.0, 0.86), frameon=True, framealpha=0.92, fontsize=13)
    save(fig, 3)

    fig, axes = plt.subplots(2, 1, figsize=(7.4, 9.2), layout="constrained")
    grid = np.array([y.min(), y.max()])
    for ax, target, pred, coef, symbol, color in zip(
        axes, [x, z], [x_y, z_y], [(cx, dx), (cz, dz)], [xl, zl], ["#138078", "#65469a"]
    ):
        ax.vlines(y, pred, target, color=blue, lw=1.0, alpha=0.22)
        ax.scatter(y, target, s=36, c=blue, alpha=0.45)
        ax.plot(grid, coef[0] + coef[1] * grid, c=blue, lw=2.4)
        ax.axvline(y[p], c=orange, ls=":", lw=1.2)
        ax.vlines(y[p], pred[p], target[p], color=color, lw=3.6, zorder=4)
        ax.scatter(y[p], pred[p], marker="x", c=color, s=80, zorder=5)
        highlight(ax, y[p], target[p])
        ax.annotate(f"{symbol}⊥ = {target[p] - pred[p]:+.2f}",
                    (y[p], (target[p] + pred[p]) / 2), xytext=(10, 0), textcoords="offset points",
                    color=color, va="center", fontsize=15,
                    bbox=dict(fc="white", ec="none", alpha=0.88), zorder=8)
        rr = np.corrcoef(y, target)[0, 1]
        pp = p_t(rr * math.sqrt((n - 2) / max(1e-15, 1 - rr * rr)), n - 2)
        ax.set(xlabel=yl, ylabel=symbol,
               title=f"{symbol} = {signed(coef[0], [(coef[1], yl)])} + {symbol}⊥\n"
                     f"r({n - 2}) = {rr:.3f}，{fp(pp)}，{judged(pp)}\n"
                     f"{symbol}⊥ = 观测 − 由{yl}做的预测")
    fig.suptitle(f"同一个{yl}，两根带正负号的残差", fontsize=20)
    save(fig, 4)

    fig, ax = plt.subplots(figsize=(7.2, 7.2), layout="constrained")
    ax.axhline(0, c="#9aabb4", lw=1)
    ax.axvline(0, c="#9aabb4", lw=1)
    ax.scatter(u, v, c=blue, s=46, alpha=0.55)
    span = np.array([u.min(), u.max()])
    ax.plot(span, resid_intercept + slope * span, c=blue, lw=2.4,
            label=f"b = {slope:.3f} = β{xl}")
    ax.hlines(v[p], 0, u[p], colors="#138078", ls="--", lw=2)
    ax.vlines(u[p], v[p], 0, colors="#65469a", ls="--", lw=2)
    highlight(ax, u[p], v[p], f"P ({u[p]:+.2f}, {v[p]:+.2f})", (-12, -22))
    ax.set(xlabel=f"{xl}⊥ · 减去由{yl}预测的部分", ylabel=f"{zl}⊥ · 减去由{yl}预测的部分",
           title=f"偏相关 r({xl}⊥, {zl}⊥) = {r:.3f}\n{fp(full_p[1])}，{judged(full_p[1])}")
    ax.set_box_aspect(1)
    ax.legend(loc="best", frameon=False, fontsize=14)
    save(fig, 5)

    fig, axes = plt.subplots(2, 1, figsize=(7.4, 9.4), sharex=True, layout="constrained")
    for ax, target, title, ylabel in zip(
        axes, (v, z), ("偏相关", "半偏相关"),
        (f"{zl}⊥", zl),
    ):
        (offset, line_slope), _ = fit(target, u)
        corr = np.corrcoef(u, target)[0, 1]
        ax.axvline(0, color="#9aabb4", lw=1)
        ax.scatter(u, target, c=blue, s=42, alpha=0.5)
        ax.plot(span, offset + line_slope * span, color=blue, lw=2.4, label=f"斜率 {line_slope:.3f}")
        highlight(ax, u[p], target[p], f"P ({u[p]:+.2f}, {target[p]:+.2f})")
        if title == "偏相关":
            heading = f"偏相关 r({xl}⊥, {zl}⊥) = {corr:.3f}\n{fp(full_p[1])}，{judged(full_p[1])}"
        else:
            heading = (f"半偏 sr = r({xl}⊥, {zl}) = {corr:.3f}\n"
                       f"{fp(full_p[1])}，{judged(full_p[1])}，与偏相关同一个 p\n"
                       f"sr² = ΔR² = {delta:.4f}")
        ax.set(title=heading, xlabel=f"{xl}⊥", ylabel=ylabel)
        ax.legend(loc="best", frameon=False, fontsize=14)
        assert np.isclose(line_slope, bx)
    fig.suptitle("偏相关与半偏相关 · 斜率相同", fontsize=20)
    save(fig, 6)
    print(f"{folder}: {yl}={y[p]:.2f}, {xl}⊥={u[p]:+.2f}, {zl}⊥={v[p]:+.2f}, b={bx:.3f}, r={r:.3f}")


story("phone", CLASS["screen_time"], CLASS["psqi"], CLASS["depression"], "手机", "睡眠", "抑郁", [2, 6, 10], 86)
story("exercise", CLASS["exercise"], CLASS["psqi"], CLASS["depression"], "锻炼", "睡眠", "抑郁", [2, 6, 10], 23)
