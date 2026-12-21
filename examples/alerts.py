"""Compare saved TokenLens reports offline or request a free coverage check."""
import http.client
import json
import math
import re
import sys
from datetime import datetime
from pathlib import Path

USDC = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"


def token_address(value):
    if not re.fullmatch(r"0x[0-9a-fA-F]{40}", value) or value.lower() in (USDC, "0x" + "0" * 40):
        raise ValueError("Use a Base token other than USDC")
    return value.lower()


def parse(report):
    source = report["source"]
    if report["product"] == "Liquidity & Price Impact":
        quotes = report["quotes"]
        if ([q["usdcIn"] for q in quotes] != [10, 100, 1000, 10000]
                or any(type(q[key]) not in (int, float) or not math.isfinite(q[key])
                       for q in quotes for key in ("priceChangeVs10Bps", "twoQuoteGapBps"))
                or quotes[0]["priceChangeVs10Bps"] != 0):
            raise ValueError("Expected all four valid quote sizes")
        assessment = dict(maxAbsPriceChangeBps=max(abs(q["priceChangeVs10Bps"]) for q in quotes),
                          maxTwoQuoteGapBps=max(q["twoQuoteGapBps"] for q in quotes))
    else:
        assessment = report["assessment"]
    if (report["product"] not in ("Liquidity & Price Impact", "Token Verdict AI", "Full Token Report")
            or source["chainId"] != 8453 or source["protocol"] != "Uniswap v3"
            or source["quoteAsset"].lower() != USDC
            or type(source["block"]) is not int or not 0 < source["block"] < 2**53
            or not re.fullmatch(r"0x[0-9a-fA-F]{64}", source["blockHash"])
            or source["feePpm"] not in (100, 500, 3000, 10000)):
        raise ValueError("Expected a Base liquidity, verdict or full report")
    datetime.fromisoformat(source["asOf"].replace("Z", "+00:00"))
    token_address(source["token"])
    for name in ("maxAbsPriceChangeBps", "maxTwoQuoteGapBps"):
        if type(assessment[name]) not in (float, int) or not math.isfinite(assessment[name]):
            raise ValueError("Invalid metric")
    return source, assessment["maxAbsPriceChangeBps"]


def evaluate_alert(first, second, threshold=50):
    if type(threshold) not in (float, int) or not math.isfinite(threshold) or threshold <= 0:
        raise ValueError("Use a positive threshold in bps")
    (a, previous), (b, current) = sorted((parse(first), parse(second)), key=lambda x: x[0]["block"])
    if (a["token"].lower() != b["token"].lower() or a["block"] == b["block"]
            or a["blockHash"].lower() == b["blockHash"].lower()):
        raise ValueError("Choose two distinct blocks for the same token")
    delta = round(current - previous, 3)
    decision = "alert" if delta >= threshold else "no_alert"
    if a["feePpm"] != b["feePpm"]:
        decision = "review_pool"
    return dict(blocks=[a["block"], b["block"]], deltaBps=delta, threshold=threshold, decision=decision)


def coverage(token, sepolia=False):
    token = token_address(token)
    host = "tokenlens-ai-sepolia" if sepolia else "tokenlens-ai"
    conn = http.client.HTTPSConnection(host + ".igor-3d2.workers.dev", timeout=20)
    try:
        conn.request("GET", "/v1/coverage?token=" + token, headers={"User-Agent": "TokenLens-example/1"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError("Coverage unknown")
        data = json.load(response)
        if data["chainId"] != 8453 or data["token"].lower() != token or type(data["covered"]) is not bool:
            raise ValueError("Invalid coverage response")
        return data
    finally:
        conn.close()


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args:
        samples = read(Path(__file__).with_name("alert-samples.json"))
        result = [evaluate_alert(samples[i], samples[j]) for i, j in [(1, 2), (0, 1), (2, 3)]]
    elif args[0] == "--coverage" and args[2:] in ([], ["--sepolia"]) and len(args) >= 2:
        result = coverage(args[1], len(args) == 3)
    elif len(args) in (2, 3) and not args[0].startswith("--"):
        result = evaluate_alert(read(args[0]), read(args[1]), float(args[2]) if len(args) == 3 else 50)
    else:
        raise SystemExit("Expected two reports and optional threshold or --coverage TOKEN [--sepolia]")
    print(json.dumps(result, indent=2))
