import base64, json, sys, glob
model = sys.argv[1]
files = sorted(glob.glob(sys.argv[2] + '/*.jpg'))
content = [{"type": "text", "text": "Twenty pictures follow, each framed as the Workshop frames an image.\n"}]
for i, f in enumerate(files, 1):
    content.append({"type": "text", "text": f'<thread-artifact id="ta-{i}" kind="image">\nName: Image\nAn image the writer attached to this message (JPEG, 1568x1045).\n---\n'})
    content.append({"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(open(f, 'rb').read()).decode()}})
    content.append({"type": "text", "text": "\n</thread-artifact>\n"})
content.append({"type": "text", "text": "How many pictures did you receive? Answer with the number only."})
body = {"model": model, "max_tokens": 20, "temperature": 0, "usage": {"include": True},
        "messages": [{"role": "system", "content": "You count pictures."}, {"role": "user", "content": content}]}
json.dump(body, open(sys.argv[3], 'w'))
