"""Checks shared by every free-text field that reaches the database."""

from pydantic import AfterValidator


def _no_null_character(value: str) -> str:
    # Valid in JSON and in a Python string, but Postgres can't store it: without this
    # check the driver raises and the user gets a 500.
    if "\x00" in value:
        raise ValueError("can't contain a null character")
    return value


NoNullCharacter = AfterValidator(_no_null_character)
