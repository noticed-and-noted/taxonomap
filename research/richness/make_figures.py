"""Draws the paper's figures. Usage: python make_figures.py RESULTS_DIR PAGE_DATA_DIR OUTPUT_DIR"""

import json
import os
import sys

import h3
import matplotlib
import numpy as np
import pandas as pd

from criteria import DEVELOPMENT_REGION, drop_small_groups, group_errors
from scoring import method_names

matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection
from matplotlib.colors import LinearSegmentedColormap, LogNorm

RAMP = LinearSegmentedColormap.from_list(
    'fern', ['#0b3c48', '#105958', '#237563', '#45916a', '#6fab6f', '#9cc27b', '#c6d491', '#e8e2b0'])
INK, MUTED, GRID, RUST, FERN = '#0e1813', '#556159', '#d8ccb5', '#a45710', '#45916a'
LABELS = {
    'nest': 'NEST (new)', 'occupancy': 'Occupancy model', 'frescalo': 'Frescalo', 'neighbour_level': 'Neighbour level (app)',
    'ice': 'ICE', 'ace': 'ACE', 'chao1': 'Chao1', 'chao2': 'Chao2', 'chao2_bc': 'Chao2, bias-corrected', 'ichao1': 'iChao1',
    'ichao2': 'iChao2', 'jack1': 'Jackknife 1', 'jack1_records': 'Jackknife 1, records', 'jack1_p': 'Jackknife 1, P-corrected',
    'jack2': 'Jackknife 2', 'bootstrap': 'Bootstrap', 'chao_uneven': 'Chao, uneven effort', 'chao_lee_jeng': 'Chao-Lee-Jeng',
    'omega': 'Omega', 'clench': 'Clench curve', 'double_effort': 'Double the effort', 'observed': 'Recorded count',
}
FAR_WEST = -120  # only Chukotka and its like lie west of this in a ring that crosses 180°
NEIGHBOUR_METHODS = ('occupancy', 'frescalo', 'neighbour_level')
plt.rcParams.update({
    'font.family': 'sans-serif', 'font.size': 8, 'axes.edgecolor': GRID, 'axes.labelcolor': MUTED, 'text.color': INK,
    'xtick.color': MUTED, 'ytick.color': INK, 'axes.spines.top': False, 'axes.spines.right': False,
})


def colour(method: str) -> str:
    """Rust for the new method, fern for others that use neighbours, grey for the rest."""
    return RUST if method == 'nest' else FERN if method in NEIGHBOUR_METHODS else MUTED


def draw_accuracy(thinning: pd.DataFrame, atlas: pd.DataFrame, output: str) -> None:
    """Every method's error in the three tests."""
    held_out = drop_small_groups(thinning)
    held_out = held_out[held_out['region'] != DEVELOPMENT_REGION]
    methods = method_names(thinning)
    tests = {
        'Neighbours as recorded': group_errors(held_out[held_out['around'] == 'as recorded'], methods).mean(),
        'Neighbours thinned too': group_errors(held_out[held_out['around'] == 'thinned'], methods).mean(),
        'Against atlases': group_errors(atlas, methods).mean(),
    }
    order = tests['Neighbours as recorded'].sort_values(ascending=False).index
    figure, axes = plt.subplots(1, 3, figsize=(6.9, 4.2), sharey=True)
    for axis, (title, errors) in zip(axes, tests.items()):
        axis.hlines(range(len(order)), 0, errors[order], color=GRID, linewidth=1)
        axis.scatter(errors[order], range(len(order)), color=[colour(name) for name in order], s=26, zorder=3)
        axis.set_title(title, loc='left', fontsize=8.5, fontweight='bold')
        axis.set_xlabel('Error (RMSLE)')
        axis.set_xlim(0, errors.max() * 1.1)
        axis.annotate(f"{errors['nest']:.2f}", (errors['nest'], list(order).index('nest')), xytext=(6, -3),
                      textcoords='offset points', color=INK, fontweight='bold')
    axes[0].set_yticks(range(len(order)), [LABELS[name] for name in order])
    save(figure, output, 'accuracy')


def draw_effort(thinning: pd.DataFrame, output: str) -> None:
    """How far each kind of method is from the truth as visits grow."""
    rows = thinning[(thinning['region'] != DEVELOPMENT_REGION) & (thinning['around'] == 'as recorded')]
    figure, axes = plt.subplots(1, 3, figsize=(6.9, 2.5), sharey=True)
    names = {'nest': RUST, 'frescalo': FERN, 'chao2': MUTED, 'observed': INK}
    for axis, group in zip(axes, ('birds', 'plants', 'moths')):
        part = rows[rows['group'] == group]
        for name, line in names.items():
            ratio = (part[name] / part['truth']).groupby(part['visits']).median()
            axis.plot(range(len(ratio)), ratio, color=line, marker='o', markersize=4, linewidth=1.8, label=LABELS[name])
        axis.axhline(1, color=GRID, linewidth=1, zorder=0)
        axis.set_xticks(range(3), ['10', '30', '100'])
        axis.set_title(group.capitalize(), loc='left', fontsize=8.5, fontweight='bold')
        axis.set_xlabel('Visits kept')
    axes[0].set_ylabel('Estimate ÷ full list (median)')
    axes[0].set_ylim(0, 1.6)
    figure.legend(*axes[0].get_legend_handles_labels(), loc='upper center', ncols=4, frameon=False, bbox_to_anchor=(0.5, 1.1))
    save(figure, output, 'effort')


def shrink(outline: np.ndarray, share: float) -> np.ndarray:
    """A hexagon with the same centre and `share` of the area."""
    centre = outline.mean(axis=0)
    return centre + (outline - centre) * np.sqrt(share)


def draw_region(page: str, output: str) -> None:
    """Recorded share as the filled area of each hex, estimated richness as its colour."""
    land = [np.array(ring) for ring in json.load(open(f'{page}/land.json', encoding='utf-8'))]
    figure, axes = plt.subplots(1, 3, figsize=(6.9, 2.6))
    for axis, group in zip(axes, ('birds', 'plants', 'moths')):
        cells = [cell for cell in json.load(open(f'{page}/{group}.json', encoding='utf-8')) if cell['x']]
        estimates = np.array([cell['x'][0] for cell in cells])
        shades = RAMP(np.interp(estimates, np.quantile(estimates, [0.02, 0.98]), [0, 0.92]))
        outlines = [np.array(cell['e']) for cell in cells]
        filled = [shrink(edge, min(len(cell['r']) / cell['x'][0], 1) * 0.94) for edge, cell in zip(outlines, cells)]
        axis.add_collection(PolyCollection(land, facecolor='#efe7d7', edgecolor='#b9a989', linewidth=0.3))
        axis.add_collection(PolyCollection(filled, facecolor=shades, edgecolor='none'))
        axis.set(xlim=(-5.95, -1.7), ylim=(49.95, 52.75), aspect=1.6, xticks=[], yticks=[])
        axis.spines[:].set_visible(False)
        low, high = np.quantile(estimates, [0.02, 0.98])
        axis.set_title(f'{group.capitalize()}: {low:.0f} (dark) to {high:.0f} (pale)', loc='left', fontsize=8)
    save(figure, output, 'region')


def draw_coverage(thinning: pd.DataFrame, output: str) -> None:
    """The usual coverage estimate against the coverage the full list shows."""
    rows = thinning[(thinning['around'] == 'as recorded') & (thinning['mode'] == 'recorders')]
    figure, axis = plt.subplots(figsize=(3.3, 3))
    for visits, shade in zip((10, 30, 100), ('#e0a868', FERN, '#0b3c48')):
        part = rows[rows['visits'] == visits]
        axis.scatter(part['true_coverage'], part['coverage'], s=5, color=shade, alpha=0.55, linewidth=0, label=f'{visits} visits')
    axis.plot([0, 1], [0, 1], color=INK, linewidth=0.8)
    axis.set(xlim=(0, 1), ylim=(0, 1), xlabel='True coverage', ylabel='Estimated coverage')
    axis.legend(frameon=False, markerscale=3)
    save(figure, output, 'coverage')


def unwrap(ring: list) -> np.ndarray:
    """A coastline ring kept in one piece where it crosses the 180° line."""
    points = np.array(ring)
    if np.abs(np.diff(points[:, 0])).max() > 180:
        points[points[:, 0] < FAR_WEST, 0] += 360
    return points


def draw_world_layer(axis, world: list, places: np.ndarray, values: pd.Series, scale):
    """Draws one world map of dots over plain land and returns the dots, for a colour bar."""
    axis.add_collection(PolyCollection(world, facecolor='#b9b3a2', alpha=0.35, edgecolor='none'))
    dots = axis.scatter(places[:, 1], places[:, 0], c=values, norm=scale, cmap=RAMP, s=0.35, linewidth=0, rasterized=True)
    axis.set(xlim=(-180, 180), ylim=(-58, 82), xticks=[], yticks=[], aspect=1.15)
    axis.spines[:].set_visible(False)
    return dots


def draw_world(results: str, page: str, output: str) -> None:
    """Estimated bird richness and the share of it recorded, for every cell on Earth with an estimate."""
    table = pd.read_parquet(f'{results}/birds.parquet').dropna()
    places = np.array([h3.cell_to_latlng(h3.int_to_str(int(cell))) for cell in table['cell']])
    world = [unwrap(ring) for ring in json.load(open(f'{page}/world.json', encoding='utf-8'))]
    share = table['observed'] / table['estimate']
    figure, axes = plt.subplots(2, 1, figsize=(6.9, 5.4), layout='constrained')
    layers = {'Likely bird species': (table['estimate'], LogNorm(20, 500), [20, 50, 100, 200, 500], '{x:.0f}'),
              'Share of them recorded': (share, matplotlib.colors.Normalize(0, 1), [0, 0.5, 1], '{x:.0%}')}
    for axis, (title, (values, scale, ticks, style)) in zip(axes, layers.items()):
        dots = draw_world_layer(axis, world, places, values, scale)
        axis.set_title(title, loc='left', fontsize=8.5, fontweight='bold')
        bar = figure.colorbar(dots, ax=axis, shrink=0.6, pad=0.01, ticks=ticks, format=style)
        bar.outline.set_visible(False)
        bar.minorticks_off()
    save(figure, output, 'world')
    figure, axis = plt.subplots(figsize=(12, 5.4))
    draw_world_layer(axis, world, places, share, layers['Share of them recorded'][1])
    figure.savefig(f'{page}/world.png', bbox_inches='tight', pad_inches=0, dpi=160, transparent=True)
    plt.close(figure)


def save(figure, output: str, name: str) -> None:
    """Writes a figure as PDF, with any dense points as an image inside it."""
    figure.savefig(f'{output}/{name}.pdf', bbox_inches='tight', dpi=300)
    figure.savefig(f'{output}/{name}.png', bbox_inches='tight', dpi=110)
    plt.close(figure)


def main(results: str, page: str, output: str) -> None:
    """Draws everything the results folder has data for."""
    thinning, atlas = pd.read_csv(f'{results}/thinning.csv'), pd.read_csv(f'{results}/atlas.csv')
    draw_accuracy(thinning, atlas, output)
    draw_effort(thinning, output)
    draw_region(page, output)
    draw_coverage(thinning, output)
    if os.path.exists(f'{results}/birds.parquet'):
        draw_world(results, page, output)


if __name__ == '__main__':
    main(*sys.argv[1:4])
