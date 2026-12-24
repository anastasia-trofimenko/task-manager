from django.contrib.auth.models import User
from rest_framework import serializers

from .models import Category, Plan, PlanItem, Project, TaskTemplate, Team


class TaskSerializer(serializers.ModelSerializer):
    team = serializers.CharField(max_length=150)
    category = serializers.CharField(max_length=80)
    project = serializers.CharField(max_length=150)
    minutes = serializers.IntegerField(min_value=1, max_value=1000000)
    available = serializers.IntegerField(min_value=0, max_value=1000000)

    class Meta:
        model = TaskTemplate
        fields = ['id', 'code', 'title', 'description', 'team', 'category', 'project', 'priority', 'minutes', 'available']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data.update(team=instance.team.name, category=instance.category.name, project=instance.project.name)
        return data

    def save(self, **kwargs):
        for field, model in [('team', Team), ('category', Category), ('project', Project)]:
            kwargs[field] = model.objects.get_or_create(name=self.validated_data[field])[0]
        return super().save(**kwargs)


class PlanItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlanItem
        fields = ['id', 'title', 'quantity', 'minutes']


class PlanSerializer(serializers.ModelSerializer):
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(is_staff=False))
    username = serializers.CharField(source='user.username', read_only=True)
    items = PlanItemSerializer(many=True, read_only=True)
    total = serializers.SerializerMethodField()

    class Meta:
        model = Plan
        fields = ['id', 'user', 'username', 'date', 'due_date', 'status', 'items', 'total']

    def get_total(self, obj):
        return sum(item.quantity * item.minutes for item in obj.items.all())

    def validate_status(self, value):
        if self.instance:
            error = self.instance.status_change_error(value)
            if error:
                raise serializers.ValidationError(error)
        return value

    def validate(self, attrs):
        instance = self.instance
        date = attrs.get('date', instance.date if instance else None)
        due = attrs.get('due_date', instance.due_date if instance else None)
        if date and due and due < date:
            raise serializers.ValidationError({'due_date': 'Срок не может быть раньше даты создания.'})
        return attrs
