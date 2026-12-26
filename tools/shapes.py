"""
Depth models for the four bottle shapes on theusualco.in.

Each product picture in art/ is a flat front view. To show a real 3D bottle on
the site we need to know how deep the bottle is at every point of that picture.
This file works that out per shape and returns three grids, sampled every
CELL pixels of the artwork:

  sd    signed distance to the outline, in artwork pixels (inside is positive)
  z     how far the front surface sits in front of the middle plane
  lift  height of the straight side wall at the outline (0 for round parts)

The browser (src/viewer.js) turns the grids into a closed mesh: a front shell,
a mirrored back shell, and a wall strip where lift > 0.

Run tools/make_assets.py to regenerate everything.
"""
import numpy as np
from scipy import ndimage as ndi

CELL = 8  # artwork pixels between grid nodes


def _smoothstep(a, b, x):
    t = np.clip((x - a) / float(b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _round_profile(d, r):
    """Quarter circle: 0 at the edge, r once we are r pixels inside."""
    t = np.clip(d / np.maximum(r, 1e-6), 0.0, 1.0)
    return r * np.sqrt(np.clip(1.0 - (1.0 - t) ** 2, 0.0, 1.0))


def _edt_inside(mask):
    """Distance from each inside pixel to the nearest outside pixel centre,
    shifted so the outline itself sits at 0."""
    return np.clip(ndi.distance_transform_edt(mask) - 0.5, 0.0, None)


def _signed_distance(mask):
    inside = ndi.distance_transform_edt(mask)
    outside = ndi.distance_transform_edt(~mask)
    return np.where(mask, inside - 0.5, -(outside - 0.5))


def _revolve(mask, y0, y1, cover=None):
    """Treat rows y0..y1 as a solid of revolution around each row's centre.

    cover is the 0..1 alpha of the artwork. Using it gives each row a width
    that changes smoothly from row to row, so the shell has no ridges."""
    h, w = mask.shape
    z = np.zeros((h, w), np.float32)
    xs = np.arange(w, dtype=np.float32) + 0.5
    rads = np.zeros(h, np.float32)
    cxs = np.zeros(h, np.float32)
    for y in range(h):
        row = mask[y]
        if not row.any():
            continue
        if cover is not None:
            c = cover[y]
            tot = float(c.sum())
            rads[y] = 0.5 * tot
            cxs[y] = float((c * xs).sum()) / max(tot, 1e-6)
        else:
            idx = np.flatnonzero(row)
            rads[y] = 0.5 * (idx[-1] + 1 - idx[0])
            cxs[y] = 0.5 * (idx[0] + idx[-1] + 1)
    for y in range(max(0, y0), min(h, y1 + 1)):
        if rads[y] <= 0:
            continue
        zz = np.sqrt(np.clip(rads[y] ** 2 - (xs - cxs[y]) ** 2, 0.0, None))
        z[y] = np.where(mask[y], zz, 0.0)
    return z


def _unwrap(mask, cover, y0, y1):
    """Label wrap for round bottles.

    The artwork shows the label flat. On a round bottle it wraps, so a point
    at angle a around the bottle must read the artwork a*radius pixels from
    the centre line, not sin(a)*radius. Returns that shift in pixels."""
    h, w = mask.shape
    xs = np.arange(w, dtype=np.float32) + 0.5
    out = np.zeros((h, w), np.float32)
    for y in range(max(0, y0), min(h, y1 + 1)):
        c = cover[y]
        tot = float(c.sum())
        if tot < 4:
            continue
        rad = 0.5 * tot
        cx = float((c * xs).sum()) / tot
        t = np.clip((xs - cx) / rad, -1.0, 1.0)
        out[y] = rad * np.arcsin(t) - (xs - cx)
    # rows above and below keep the nearest row's shift so the grid can blend
    return out


def _cylinder(shape, cx, rad, y0, y1):
    h, w = shape
    xs = np.arange(w, dtype=np.float32) + 0.5
    zz = np.sqrt(np.clip(rad * rad - (xs - cx) ** 2, 0.0, None))
    z = np.zeros((h, w), np.float32)
    z[max(0, y0):min(h, y1 + 1)] = zz[None, :]
    return z


def _end_cap(z, mask, y_edge, r, top=True):
    """Round off the flat end of a cylinder so it catches a highlight."""
    h, w = mask.shape
    ys = np.arange(h, dtype=np.float32)[:, None] + 0.5
    d = (ys - y_edge) if top else (y_edge - ys)
    f = _round_profile(np.clip(d, 0, None), r) / r
    band = (d >= 0) & (d < r)
    return np.where(band, z * (0.55 + 0.45 * f), z)


# --------------------------------------------------------------------------
# 5 L can (902 x 1341 artwork)
# --------------------------------------------------------------------------
def can(rgba):
    alpha = rgba[..., 3] > 127
    rgb = rgba[..., :3].astype(np.int32)
    h, w = alpha.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    # The grip slot in the handle is drawn as a slightly darker pill. In 3D
    # it becomes a real hole you can see through.
    slot = (np.abs(rgb - np.array([244, 243, 239])).sum(-1) <= 4)
    box = (xx > 150) & (xx < 490) & (yy > 120) & (yy < 226)
    slot = ndi.binary_fill_holes(ndi.binary_opening(slot & box, iterations=2))
    slot = ndi.binary_erosion(slot, iterations=2)
    solid = alpha & ~slot

    neck_zone = (xx >= 585) & (yy < 268)          # spout and cap live here
    body = solid & ~neck_zone

    d = _edt_inside(body)
    t = _smoothstep(262.0, 420.0, yy)             # handle block -> full body
    lift = 24.0 + (190.0 - 24.0) * t
    rad = 48.0 + (56.0 - 48.0) * t
    z_body = np.where(body, lift + _round_profile(d, rad), 0.0)

    cx = 702.5
    z_neck = _cylinder((h, w), cx, 82.0, 176, 345)
    z_cap = _cylinder((h, w), cx, 103.0, 40, 179)
    z_cap = _end_cap(z_cap, alpha, 40.0, 16.0, top=True)

    z = np.maximum(z_body, np.where(alpha, np.maximum(z_neck, z_cap), 0.0))
    z = np.where(solid, z, 0.0)
    lift_field = np.where(body, lift, 0.0)
    return solid, z.astype(np.float32), lift_field.astype(np.float32), None


# --------------------------------------------------------------------------
# 500 ml bottle with a screw cap (492 x 1308): dish wash, car shampoo
# --------------------------------------------------------------------------
def bottle(rgba):
    alpha = rgba[..., 3] > 127
    cover = rgba[..., 3].astype(np.float32) / 255.0
    h, w = alpha.shape
    z = _revolve(alpha, 0, h - 1, cover)
    z = _end_cap(z, alpha, 40.0, 14.0, top=True)
    return alpha, z, np.zeros((h, w), np.float32), _unwrap(alpha, cover, 0, h - 1)


# --------------------------------------------------------------------------
# 500 ml pump bottle (539 x 1379): hand wash
# --------------------------------------------------------------------------
def pump(rgba):
    alpha = rgba[..., 3] > 127
    h, w = alpha.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    cover = rgba[..., 3].astype(np.float32) / 255.0
    z = _revolve(alpha, 96, h - 1, cover)          # stem, collar and bottle

    # The press pad and spout: a rounded pad over the stem that thins out
    # into the spout on the right.
    head = alpha & (yy < 96)
    d = _edt_inside(head)
    half = 70.0 - (70.0 - 26.0) * _smoothstep(300.0, 470.0, xx)
    r = np.minimum(28.0, half)
    z_head = np.where(head, (half - r) + _round_profile(d, r), 0.0)
    # the pad has no straight side wall where it is thin, so fold the
    # extra height into the dome instead of a wall
    z = np.where(head, z_head * np.clip(d / 6.0, 0.0, 1.0) ** 0.5, z)
    return alpha, z.astype(np.float32), np.zeros((h, w), np.float32), _unwrap(alpha, cover, 284, h - 1)


# --------------------------------------------------------------------------
# 500 ml trigger spray (581 x 1415): glass cleaner
# --------------------------------------------------------------------------
def spray(rgba):
    alpha = rgba[..., 3] > 127
    h, w = alpha.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    cover = rgba[..., 3].astype(np.float32) / 255.0
    z = _revolve(alpha, 168, h - 1, cover)         # stem, collar and bottle

    head = alpha & (yy < 168)
    d = _edt_inside(head)
    half = 100.0 - (100.0 - 44.0) * _smoothstep(400.0, 535.0, xx)
    r = np.minimum(34.0, half)
    z_head = np.where(head, (half - r) + _round_profile(d, r), 0.0)
    z = np.where(head, z_head * np.clip(d / 6.0, 0.0, 1.0) ** 0.5, z)
    # blend the slab into the round stem below it
    blend = _smoothstep(150.0, 176.0, yy)
    z_stem = _cylinder((h, w), 285.5, 116.0, 140, 200)
    z = np.where(alpha & (yy >= 140) & (yy < 200),
                 np.maximum(z * (1 - blend), np.minimum(z_stem, 116.0) * blend), z)
    z = np.where(alpha, z, 0.0)
    return alpha, z.astype(np.float32), np.zeros((h, w), np.float32), _unwrap(alpha, cover, 364, h - 1)


SHAPES = {"can": can, "bottle": bottle, "pump": pump, "spray": spray}


def grids(rgba, shape):
    """Return the three node grids for one artwork picture."""
    solid, z, lift, wrap = SHAPES[shape](rgba)
    h, w = solid.shape
    sd = _signed_distance(solid)
    gw = int(np.ceil(w / CELL)) + 1
    gh = int(np.ceil(h / CELL)) + 1
    # pad so that every node has a pixel to read
    pw, ph = (gw - 1) * CELL + 1, (gh - 1) * CELL + 1
    def pad(a, fill):
        out = np.full((max(ph, h), max(pw, w)), fill, np.float32)
        out[:h, :w] = a
        return out
    sdp, zp, lp = pad(sd, -64.0), pad(z, 0.0), pad(lift, 0.0)
    # a light blur keeps the shell free of single pixel steps
    zs = ndi.gaussian_filter(zp, 1.2)
    zs = np.where(pad(solid.astype(np.float32), 0.0) > 0.5, zs, 0.0)
    ys = np.arange(gh) * CELL
    xs = np.arange(gw) * CELL
    node_sd = sdp[np.ix_(ys, xs)]
    node_z = zs[np.ix_(ys, xs)]
    node_l = lp[np.ix_(ys, xs)]
    # lift at a node just outside the outline: copy from the nearest inside
    # pixel so the wall height is defined along the whole outline
    idx = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    near_l = lift[idx[0], idx[1]]
    nlp = pad(near_l, 0.0)
    node_l = np.where(node_sd > 0, node_l, nlp[np.ix_(ys, xs)])
    node_z = np.where(node_sd > 0, np.maximum(node_z, node_l), 0.0)
    node_u = None
    if wrap is not None:
        node_u = pad(wrap, 0.0)[np.ix_(ys, xs)]
    return {
        "w": int(w), "h": int(h), "cell": CELL, "gw": gw, "gh": gh,
        "wrap": node_u,
        "sd": node_sd.astype(np.float32),
        "z": node_z.astype(np.float32),
        "lift": node_l.astype(np.float32),
        "solid": solid,
        "zfull": z,
    }
