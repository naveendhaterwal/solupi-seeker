# Reference asset extraction

Cuts logos, photos, illustrations and backgrounds out of `frontend/images/` into `assets/images/`.

    python3 crops.py spec1.json && python3 crops.py spec2.json   # raw crops (cwd)
    python3 process.py                                            # masks, keying, feathering → assets/images

Requires Pillow. Crop boxes are in source-image pixels; see spec*.json.
