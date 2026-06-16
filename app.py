import re
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_html_tags(html_str):
    """Converts HTML to plain text, preserving link URLs in parentheses."""
    if not html_str:
        return ""
    # Convert <code> tags to tick marks for Twitter
    text = re.sub(r'<code>(.*?)</code>', r'`\1`', html_str)
    # Replace <a href="...">text</a> with "text (URL)"
    text = re.sub(r'<a\s+[^>]*href="([^"]+)"[^>]*>(.*?)</a>', r'\2 (\1)', text)
    # Remove all other HTML tags
    text = re.sub(r'<[^>]+>', '', text)
    # Unescape HTML entities
    text = text.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&#39;', "'")
    # Clean extra whitespace
    text = re.sub(r'\s+', ' ', text)
    return text.strip()

def parse_content_html(html_content):
    """Splits the entry content HTML into individual update items."""
    if not html_content:
        return []
    # Pattern to find h3 tags and match everything until the next h3 tag or end of string
    pattern = r'<h3>(.*?)</h3>(.*?(?=(?:<h3>|$)))'
    matches = re.findall(pattern, html_content, re.DOTALL)
    
    items = []
    for index, (title, body) in enumerate(matches):
        type_str = title.strip()
        body_str = body.strip()
        items.append({
            'id': index,
            'type': type_str,
            'description_html': body_str,
            'description_text': clean_html_tags(body_str)
        })
    return items

def fetch_and_parse_feed():
    """Fetches the XML feed and parses it into structured release notes."""
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        
        # Atom feed namespace
        namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
        
        releases = []
        for entry in root.findall('atom:entry', namespaces):
            date_str = entry.find('atom:title', namespaces).text.strip()
            updated_str = entry.find('atom:updated', namespaces).text.strip()
            
            link_elem = entry.find('atom:link[@rel="alternate"]', namespaces)
            if link_elem is None:
                link_elem = entry.find('atom:link', namespaces)
            link_str = link_elem.attrib.get('href', '') if link_elem is not None else ''
            
            content_elem = entry.find('atom:content', namespaces)
            content_html = content_elem.text if content_elem is not None else ""
            
            items = parse_content_html(content_html)
            
            releases.append({
                'date': date_str,
                'updated': updated_str,
                'link': link_str,
                'items': items
            })
            
        return {
            'success': True,
            'releases': releases,
            'feed_title': root.find('atom:title', namespaces).text.strip() if root.find('atom:title', namespaces) is not None else "BigQuery Release Notes",
            'feed_updated': root.find('atom:updated', namespaces).text.strip() if root.find('atom:updated', namespaces) is not None else ""
        }
    except Exception as e:
        return {
            'success': False,
            'error': str(e)
        }

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    data = fetch_and_parse_feed()
    return jsonify(data)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
