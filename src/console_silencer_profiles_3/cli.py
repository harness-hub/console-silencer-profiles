import argparse


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="console_silencer_profiles_3", description="console-silencer-profiles")
    p.add_argument('--version', action='store_true', help='Print version')
    return p


def main(argv: list[str] | None = None) -> int:
    p = build_parser()
    args = p.parse_args(argv)
    if args.version:
        from . import __version__
        print(__version__)
        return 0
    p.print_help()
    return 0
