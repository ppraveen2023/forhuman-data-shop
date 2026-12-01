# ForHuman Data Shop

Front end for the ForHuman egocentric data shop: configure a dataset, check availability,
see the MCAP + Foxglove delivery format, request samples or a quote, and compare ForHuman
with public egocentric datasets.

- `index.html`: shop (configurator, availability, delivery format, sample request)
- `benchmark.html`: comparison with public datasets, QA metrics, model results

Plain HTML, CSS and JS. No build step. It runs on mock data until the backend is connected.

## Run locally

```bash
python -m http.server 8791
```

Open http://localhost:8791. Add `?demo=1` to see the layout filled with fake demo numbers.

## Backend

Everything the backend needs (endpoints, request and response shapes, MCAP and layout spec)
is in [BACKEND_HANDOFF.md](BACKEND_HANDOFF.md).

www.forhuman.in
