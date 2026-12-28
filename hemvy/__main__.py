"""python3 -m hemvy [--data FOLDER] [--port 8420] [--bind 0.0.0.0] | --code | --reset-password"""
import argparse
import os

from .server import serve
from .store import Store

p = argparse.ArgumentParser(prog='hemvy', description='A home dashboard for Homey Pro.')
p.add_argument('--data', default=os.environ.get('HEMVY_DATA', os.path.expanduser('~/.hemvy')), help='folder for settings')
p.add_argument('--port', type=int, default=int(os.environ.get('HEMVY_PORT', 8420)))
p.add_argument('--bind', default=os.environ.get('HEMVY_BIND', '0.0.0.0'))
p.add_argument('--code', action='store_true', help='show the code for the first start')
p.add_argument('--reset-password', action='store_true', help='forget the password; a new first-start code is made, the rest is kept')
a = p.parse_args()
if a.reset_password:
    s = Store(a.data)
    s.change(password=None)
    s.sign_out()
if a.code or a.reset_password:
    s = Store(a.data)
    print('Already set up. Use --reset-password if the password is lost.' if s.ready else s.setup_code())
else:
    serve(a.data, a.port, a.bind)