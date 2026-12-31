# 公開用の単体版 docs/index.html を作る: python3 build-standalone.py
import subprocess,re
js=subprocess.run(['node_modules/.bin/esbuild','standalone/entry.js','--bundle','--minify','--format=esm','--charset=utf8'],check=True,capture_output=True,text=True).stdout.replace('</script','<\\/script')
h=open('index.html').read()
def rep(a,b):
    global h
    assert h.count(a)==1,a
    h=h.replace(a,b)
h=re.sub(r'<script type="importmap">.*?</script>\n?','',h)
h=re.sub(r'<meta name="claude:search".*?>\n','',h)
rep('<p>対戦できるのは、このページに個別に招待され、claude.aiにログインしている人です。</p>','<p>アカウントは不要です。ブラウザ同士で直接通信するため、対戦相手にはあなたのIPアドレスが伝わります。知っている人と遊んでください。</p>')
rep('相手にもこのページを開いてもらい、この数字を伝えてください。','相手にも同じゲームを開いてもらい、この数字を伝えてください。')
rep('<script type="module" src="game.js"></script>','<script type="module">'+js+'</script>')
open('docs/index.html','w').write(h)
