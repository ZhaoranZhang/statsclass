// Deterministic diagnostic datasets, so controls reproduce the same plots.
// rng and normal come from ../shared/stats.js. n is an argument: this file does not read the DOM.
function simData(kind, seed, n) {
    const R = rng(seed), x = [], y = [];
    for (let i = 0; i < n; i++) {
        const xi = 12 * R(), z = normal(R);
        let noise = z * 2.0;
        if (kind === 'curve')
            noise = 0.48 * (xi - 6) ** 2 - 5.8 + z * 1.1;
        if (kind === 'funnel')
            noise = z * (0.3 + xi * .95);
        if (kind === 'skew')
            noise = 4.0 * (Math.exp(.72 * z) - Math.exp(.72 * .72 / 2));
        if (kind === 'tail') {
            noise = z * 1.4;
            if (R() < .10)
                noise += (R() < .5 ? -1 : 1) * (16 + 8 * R());
        }
        x.push(xi);
        y.push(19 - xi + noise);
    }
    return { x, y };
}
