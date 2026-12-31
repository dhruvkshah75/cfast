"""Errors that are shown to the user as one clear line, without a traceback."""


class CfastError(Exception):
    """Something the user can act on."""


class BrowserError(CfastError):
    """The browser answered, but could not do what was asked."""


class NotConnected(BrowserError):
    """No browser with the cfast extension is running."""
