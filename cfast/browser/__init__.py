"""The private link between the cfast command and its browser extension.

    cfast  <-- Unix socket -->  host.py  <-- native messaging -->  extension

client.py is used by the command, host.py is started by the browser, and
install.py tells browsers where to find it.
"""
