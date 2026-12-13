"""Clip Copernicus DEM GLO-30 (COG on AWS open data, no login) to the town bbox + margin.
Output: data/raw/dem.tif. Credit: Contains modified Copernicus data (DEM GLO-30), (c) ESA/EU."""
import rasterio, os
from rasterio.windows import from_bounds
URL = "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N32_00_E034_00_DEM/Copernicus_DSM_COG_10_N32_00_E034_00_DEM.tif"
W,S,E,N = 34.850,32.230,34.910,32.305
out = os.path.join(os.path.dirname(__file__), "..", "raw", "dem.tif")
with rasterio.open(URL) as src:
    win = from_bounds(W,S,E,N, src.transform).round_offsets().round_lengths()
    arr = src.read(1, window=win)
    prof = src.profile; prof.update(height=arr.shape[0], width=arr.shape[1], transform=src.window_transform(win), tiled=False, compress="deflate")
    prof.pop("blockxsize",None); prof.pop("blockysize",None)
    with rasterio.open(out,"w",**prof) as dst: dst.write(arr,1)
print(arr.shape, arr.min(), arr.max())
